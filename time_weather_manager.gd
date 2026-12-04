extends Node
class_name TimeWeatherManager

## Sistem Waktu & Cuaca Tropis Pedesaan Indonesia (Kampungku):
## - Siklus 24 jam halus (Subuh -> Pagi -> Siang -> Sore -> Senja -> Malam)
## - 4 kondisi cuaca (Cerah, Berawan, Hujan, Hujan Deras) dengan prakiraan cuaca besok
## - Hujan otomatis menyiram tanah cangkul di Ladang + audio hujan meredam hangat saat di dalam ruangan!

enum WeatherType { CERAH, BERAWAN, HUJAN, HUJAN_DERAS }

const DAY_NAMES: Array[String] = [
	"Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"
]

const WEATHER_NAMES: Dictionary = {
	WeatherType.CERAH: "Cerah",
	WeatherType.BERAWAN: "Berawan",
	WeatherType.HUJAN: "Hujan",
	WeatherType.HUJAN_DERAS: "Hujan Deras",
}

const RAIN_AMBIENT_PATH: String = "res://audio/sfx/rain_ambient.wav"

# Keyframe rona cahaya 24 jam (jam -> Color CanvasModulate lembut, tetap terbaca jelas & dramatis saat lampu menyala)
const LIGHT_KEYFRAMES: Array[Dictionary] = [
	{ "h": 0.0,  "c": Color(0.30, 0.36, 0.60, 1.0) },
	{ "h": 4.5,  "c": Color(0.35, 0.40, 0.64, 1.0) },
	{ "h": 6.0,  "c": Color(0.98, 0.85, 0.75, 1.0) },
	{ "h": 7.5,  "c": Color(1.00, 0.96, 0.89, 1.0) },
	{ "h": 12.0, "c": Color(1.00, 0.99, 0.95, 1.0) },
	{ "h": 15.5, "c": Color(1.00, 0.90, 0.75, 1.0) },
	{ "h": 17.25, "c": Color(0.90, 0.64, 0.50, 1.0) },
	{ "h": 18.75, "c": Color(0.45, 0.44, 0.68, 1.0) },
	{ "h": 20.0, "c": Color(0.30, 0.36, 0.60, 1.0) },
	{ "h": 24.0, "c": Color(0.30, 0.36, 0.60, 1.0) },
]

@export var minutes_per_real_second: float = 2.5
@export var start_hour: int = 6
@export var start_minute: int = 30
@export var enable_midday_weather_shift: bool = true

@export var ladang_path: NodePath = ^"../Ladang"
@export var sfx_path: NodePath = ^"../SfxManager"
@export var interior_manager_path: NodePath = ^"../InteriorManager"

var day_number: int = 1
var current_minutes: float = 390.0
var current_weather: int = WeatherType.CERAH
var tomorrow_weather: int = WeatherType.BERAWAN
var is_paused: bool = false
var is_in_interior: bool = false
var lightning_flash_alpha: float = 0.0

var _ladang: Ladang = null
var _sfx: SfxManager = null
var _interior_mgr: InteriorManager = null

var _rain_player: AudioStreamPlayer = null
var _rain_stream: AudioStream = null
var _rain_tween: Tween = null
var _last_emitted_minute: int = -1
var _rain_water_timer: float = 0.0
var _thunder_timer: float = 10.0
var _midday_shift_done_day: int = -1
var _pause_reasons: Array[String] = []
var _rng := RandomNumberGenerator.new()

signal time_updated(day_num: int, hour: int, minute: int, phase_name: String)
signal day_changed(new_day: int, day_name: String, new_weather: int)
signal midnight_rollover(completed_day: int, completed_day_name: String, new_day: int)
signal weather_changed(new_weather: int, weather_name: String)
signal lightning_struck()


func _ready() -> void:
	_rng.randomize()
	current_minutes = float(clampi(start_hour, 0, 23) * 60 + clampi(start_minute, 0, 59))
	tomorrow_weather = _roll_random_weather(current_weather)

	_ladang = get_node_or_null(ladang_path) as Ladang
	_sfx = get_node_or_null(sfx_path) as SfxManager
	_interior_mgr = get_node_or_null(interior_manager_path) as InteriorManager

	if _sfx:
		_sfx.mute_changed.connect(_on_sfx_mute_changed)
	if _interior_mgr:
		_interior_mgr.entered_interior.connect(_on_entered_interior)
		_interior_mgr.exited_interior.connect(_on_exited_interior)

	_setup_rain_audio()
	_emit_time_if_changed(true)
	weather_changed.emit(current_weather, get_weather_name())


func _process(delta: float) -> void:
	if lightning_flash_alpha > 0.0:
		lightning_flash_alpha = maxf(0.0, lightning_flash_alpha - delta * 2.8)

	if is_paused:
		return

	# Majukan waktu permainan
	current_minutes += delta * minutes_per_real_second
	if current_minutes >= 1440.0:
		current_minutes -= 1440.0
		_advance_to_next_day(false)

	# Perubahan cuaca tropis alami di siang/sore (sekali per hari)
	if enable_midday_weather_shift and _midday_shift_done_day != day_number and current_minutes >= 13.5 * 60.0:
		_midday_shift_done_day = day_number
		if _rng.randf() < 0.35:
			set_weather(_roll_random_weather(current_weather))

	_emit_time_if_changed(false)

	# Efek hujan: siram otomatis petak ladang & kilat jauh saat hujan deras
	if is_raining():
		_rain_water_timer -= delta
		if _rain_water_timer <= 0.0:
			_rain_water_timer = 3.5
			_auto_water_ladang()

		if current_weather == WeatherType.HUJAN_DERAS:
			_thunder_timer -= delta
			if _thunder_timer <= 0.0:
				_thunder_timer = _rng.randf_range(11.0, 21.0)
				_trigger_lightning()


func _setup_rain_audio() -> void:
	_rain_stream = load(RAIN_AMBIENT_PATH) as AudioStream
	if _rain_stream is AudioStreamWAV:
		var wav := _rain_stream as AudioStreamWAV
		wav.loop_mode = AudioStreamWAV.LOOP_FORWARD
		wav.loop_begin = 0
		var total_frames := int(round(wav.get_length() * float(wav.mix_rate)))
		if total_frames > 0:
			wav.loop_end = total_frames

	_rain_player = AudioStreamPlayer.new()
	_rain_player.name = "RainAmbientPlayer"
	_rain_player.stream = _rain_stream
	_rain_player.volume_db = -36.0
	add_child(_rain_player)
	_update_rain_audio()


func _update_rain_audio() -> void:
	if not _rain_player or not _rain_stream:
		return
	var muted := (_sfx != null and _sfx.is_muted)
	if muted or not is_raining():
		if _rain_player.playing:
			if _rain_tween and _rain_tween.is_valid():
				_rain_tween.kill()
			_rain_tween = create_tween()
			_rain_tween.tween_property(_rain_player, "volume_db", -40.0, 0.55)
			_rain_tween.tween_callback(func():
				if (not is_raining() or (_sfx != null and _sfx.is_muted)) and _rain_player:
					_rain_player.stop()
			)
		return

	var target_db := -14.0 if current_weather == WeatherType.HUJAN else -9.0
	if is_in_interior:
		target_db -= 9.5 # Suara rintik hujan meredam hangat dari atap saat di dalam ruangan!

	if not _rain_player.playing:
		_rain_player.volume_db = -34.0
		_rain_player.play()
	if _rain_tween and _rain_tween.is_valid():
		_rain_tween.kill()
	_rain_tween = create_tween()
	_rain_tween.tween_property(_rain_player, "volume_db", target_db, 0.65).set_trans(Tween.TRANS_SINE)


func _trigger_lightning() -> void:
	if not is_in_interior:
		lightning_flash_alpha = 0.42
	lightning_struck.emit()
	if _sfx:
		var vol := -14.0 if is_in_interior else -6.5
		_sfx.play("thunder_distant", vol, 0.08)


func _auto_water_ladang() -> void:
	if _ladang and _ladang.has_method("water_all_tilled_tiles"):
		_ladang.water_all_tilled_tiles()


func _advance_to_next_day(reset_to_morning: bool) -> void:
	var completed_day := day_number
	var completed_day_name := get_day_name()
	day_number += 1
	if reset_to_morning:
		current_minutes = 6.0 * 60.0
	_midday_shift_done_day = -1
	var next_w := tomorrow_weather
	tomorrow_weather = _roll_random_weather(next_w)
	set_weather(next_w)
	day_changed.emit(day_number, get_day_name(), current_weather)
	if not reset_to_morning:
		midnight_rollover.emit(completed_day, completed_day_name, day_number)
	_emit_time_if_changed(true)


func sleep_until_morning() -> void:
	_advance_to_next_day(true)


func push_pause(reason: String) -> void:
	if not reason.is_empty() and not _pause_reasons.has(reason):
		_pause_reasons.append(reason)
	is_paused = not _pause_reasons.is_empty()


func pop_pause(reason: String) -> void:
	_pause_reasons.erase(reason)
	is_paused = not _pause_reasons.is_empty()


func serialize() -> Dictionary:
	return {
		"day_number": day_number,
		"current_minutes": current_minutes,
		"current_weather": current_weather,
		"tomorrow_weather": tomorrow_weather,
		"midday_shift_done_day": _midday_shift_done_day,
	}


func deserialize(data: Dictionary) -> void:
	if data.is_empty():
		return
	day_number = maxi(1, int(data.get("day_number", 1)))
	current_minutes = clampf(float(data.get("current_minutes", 390.0)), 0.0, 1439.9)
	tomorrow_weather = clampi(int(data.get("tomorrow_weather", WeatherType.BERAWAN)), WeatherType.CERAH, WeatherType.HUJAN_DERAS)
	_midday_shift_done_day = int(data.get("midday_shift_done_day", -1))
	var saved_w := clampi(int(data.get("current_weather", WeatherType.CERAH)), WeatherType.CERAH, WeatherType.HUJAN_DERAS)
	current_weather = saved_w
	if is_raining():
		_rain_water_timer = 0.5
		_thunder_timer = _rng.randf_range(5.0, 12.0)
	_update_rain_audio()
	weather_changed.emit(current_weather, get_weather_name())
	_emit_time_if_changed(true)


func advance_time_minutes(delta_mins: float) -> void:
	current_minutes += delta_mins
	while current_minutes >= 1440.0:
		current_minutes -= 1440.0
		_advance_to_next_day(false)
	_emit_time_if_changed(true)


func set_weather(new_weather: int) -> void:
	var clamped := clampi(new_weather, WeatherType.CERAH, WeatherType.HUJAN_DERAS)
	if current_weather == clamped:
		return
	current_weather = clamped
	if is_raining():
		_rain_water_timer = 0.5
		_thunder_timer = _rng.randf_range(5.0, 12.0)
		_auto_water_ladang()
	_update_rain_audio()
	weather_changed.emit(current_weather, get_weather_name())


func cycle_weather() -> void:
	set_weather((current_weather + 1) % 4)


func _roll_random_weather(prev_weather: int) -> int:
	# Peluang realistis desa tropis Indonesia: dominan Cerah/Berawan, sesekali Hujan
	var roll := _rng.randf()
	if roll < 0.42:
		return WeatherType.CERAH
	elif roll < 0.68:
		return WeatherType.BERAWAN
	elif roll < 0.88:
		return WeatherType.HUJAN
	else:
		return WeatherType.HUJAN_DERAS if prev_weather != WeatherType.HUJAN_DERAS else WeatherType.HUJAN


func get_hour() -> int:
	return int(floor(current_minutes / 60.0)) % 24


func get_minute() -> int:
	return int(floor(current_minutes)) % 60


func get_hour_float() -> float:
	return current_minutes / 60.0


func get_day_name() -> String:
	return DAY_NAMES[(day_number - 1) % DAY_NAMES.size()]


func get_formatted_time() -> String:
	return "%02d:%02d" % [get_hour(), get_minute()]


func get_phase_name() -> String:
	var h := get_hour_float()
	if h < 5.0:
		return "Malam"
	elif h < 6.5:
		return "Subuh"
	elif h < 11.0:
		return "Pagi"
	elif h < 15.0:
		return "Siang"
	elif h < 17.5:
		return "Sore"
	elif h < 19.0:
		return "Senja"
	else:
		return "Malam"


func get_weather_name(w: int = -1) -> String:
	var key := current_weather if w < 0 else w
	return WEATHER_NAMES.get(key, "Cerah")


func is_raining() -> bool:
	return current_weather == WeatherType.HUJAN or current_weather == WeatherType.HUJAN_DERAS


func is_night() -> bool:
	var h := get_hour_float()
	return h >= 19.0 or h < 5.5


func get_night_intensity() -> float:
	var h := get_hour_float()
	if h >= 19.25 or h < 4.75:
		return 1.0
	if h >= 17.0 and h < 19.25:
		return clampf((h - 17.0) / 2.25, 0.0, 1.0)
	if h >= 4.75 and h < 6.5:
		return clampf(1.0 - (h - 4.75) / 1.75, 0.0, 1.0)
	return 0.0


func get_lamp_intensity() -> float:
	## Intensitas nyala lampu jalan, teras, warung, & jendela rumah:
	## - Mulai menyala hangat saat petang/sore akhir (16:45), penuh saat senja & malam (18:30-05:15)
	## - Juga otomatis menyala saat cuaca gelap (Hujan / Hujan Deras) meski di siang hari!
	var h := get_hour_float()
	var time_factor := 0.0
	if h >= 18.5 or h < 5.25:
		time_factor = 1.0
	elif h >= 16.75 and h < 18.5:
		time_factor = clampf((h - 16.75) / 1.75, 0.0, 1.0)
	elif h >= 5.25 and h < 6.75:
		time_factor = clampf(1.0 - (h - 5.25) / 1.5, 0.0, 1.0)

	var weather_factor := 0.0
	if current_weather == WeatherType.HUJAN_DERAS:
		weather_factor = 0.85
	elif current_weather == WeatherType.HUJAN:
		weather_factor = 0.52
	elif current_weather == WeatherType.BERAWAN and (h >= 16.0 or h < 7.0):
		weather_factor = 0.35

	return clampf(maxf(time_factor, weather_factor), 0.0, 1.0)


func get_sun_beam_intensity() -> float:
	if is_raining() or is_night():
		return 0.0
	var h := get_hour_float()
	if h < 6.0 or h > 18.2:
		return 0.0
	var base := 1.0
	if h < 7.2:
		base = (h - 6.0) / 1.2
	elif h > 16.5:
		base = clampf(1.0 - (h - 16.5) / 1.7, 0.0, 1.0)
	if current_weather == WeatherType.BERAWAN:
		base *= 0.35
	return clampf(base, 0.0, 1.0)


func get_ambient_tint() -> Color:
	var h := get_hour_float()
	var base := Color.WHITE
	for i in range(LIGHT_KEYFRAMES.size() - 1):
		var a: Dictionary = LIGHT_KEYFRAMES[i]
		var b: Dictionary = LIGHT_KEYFRAMES[i + 1]
		if h >= float(a["h"]) and h <= float(b["h"]):
			var span: float = maxf(0.001, float(b["h"]) - float(a["h"]))
			var u: float = clampf((h - float(a["h"])) / span, 0.0, 1.0)
			base = (a["c"] as Color).lerp(b["c"] as Color, u)
			break

	match current_weather:
		WeatherType.BERAWAN:
			base = base.lerp(base * Color(0.86, 0.90, 0.97, 1.0), 0.65)
		WeatherType.HUJAN:
			base = base * Color(0.76, 0.82, 0.94, 1.0)
		WeatherType.HUJAN_DERAS:
			base = base * Color(0.66, 0.72, 0.87, 1.0)

	if lightning_flash_alpha > 0.01:
		base = base.lerp(Color(1.0, 1.0, 1.0, 1.0), clampf(lightning_flash_alpha, 0.0, 0.65))
	return base


func _emit_time_if_changed(force: bool) -> void:
	var total_min := int(floor(current_minutes))
	if force or total_min != _last_emitted_minute:
		_last_emitted_minute = total_min
		time_updated.emit(day_number, get_hour(), get_minute(), get_phase_name())


func _on_sfx_mute_changed(_muted: bool) -> void:
	_update_rain_audio()


func _on_entered_interior(_interior_node: Node2D, _door: BuildingDoor) -> void:
	is_in_interior = true
	_update_rain_audio()


func _on_exited_interior(_door: BuildingDoor) -> void:
	is_in_interior = false
	_update_rain_audio()
