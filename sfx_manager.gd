extends Node
class_name SfxManager

const POOL_SIZE: int = 8
const BGM_PATH: String = "res://audio/bgm/kampung_santai.wav"
const BGM_DEFAULT_VOLUME_DB: float = -10.0

const SFX_PATHS: Dictionary = {
	"footstep_grass": "res://audio/sfx/footstep_grass.wav",
	"footstep_stone": "res://audio/sfx/footstep_stone.wav",
	"hoe_swing": "res://audio/sfx/hoe_swing.wav",
	"hoe_dig": "res://audio/sfx/hoe_dig.wav",
	"plant_seed": "res://audio/sfx/plant_seed.wav",
	"water_splash": "res://audio/sfx/water_splash.wav",
	"harvest_pop": "res://audio/sfx/harvest_pop.wav",
	"ui_click": "res://audio/sfx/ui_click.wav",
	"ui_open": "res://audio/sfx/ui_open.wav",
	"action_denied": "res://audio/sfx/action_denied.wav",
	"indomaret_chime": "res://audio/sfx/indomaret_chime.wav",
	"alfamart_chime": "res://audio/sfx/alfamart_chime.wav",
	"door_slide": "res://audio/sfx/door_slide.wav",
	"wood_door": "res://audio/sfx/wood_door.wav",
	"thunder_distant": "res://audio/sfx/thunder_distant.wav",
	"coin_cash": "res://audio/sfx/coin_cash.wav",
	"coin_spend": "res://audio/sfx/coin_spend.wav",
	"land_expand": "res://audio/sfx/land_expand.wav",
	"fertilize_sparkle": "res://audio/sfx/fertilize_sparkle.wav",
	"npc_greet": "res://audio/sfx/npc_greet.wav",
	"crop_ready": "res://audio/sfx/crop_ready.wav",
	"sleep_lullaby": "res://audio/sfx/sleep_lullaby.wav",
	"morning_chime": "res://audio/sfx/morning_chime.wav",
	"bag_rustle": "res://audio/sfx/bag_rustle.wav",
	"furniture_interact": "res://audio/sfx/furniture_interact.wav",
	"weather_switch": "res://audio/sfx/weather_switch.wav",
	"save_chime": "res://audio/sfx/save_chime.wav",
}

@export var autoplay_bgm: bool = true

var is_muted: bool = false
var is_bgm_muted: bool = false

var _streams: Dictionary = {}
var _players: Array[AudioStreamPlayer] = []
var _next_player_idx: int = 0
var _bgm_player: AudioStreamPlayer
var _bgm_stream: AudioStream

signal mute_changed(muted: bool)
signal bgm_mute_changed(muted: bool)


func _ready() -> void:
	for key in SFX_PATHS:
		var path_str: String = String(SFX_PATHS[key])
		var stream: AudioStream = _load_audio_safe(path_str)
		if stream:
			_streams[key] = stream

	for i in range(POOL_SIZE):
		var player := AudioStreamPlayer.new()
		player.name = "SfxPlayer_%d" % i
		add_child(player)
		_players.append(player)

	_setup_bgm()


func _load_audio_safe(res_path: String) -> AudioStream:
	if ResourceLoader.exists(res_path):
		var loaded := load(res_path) as AudioStream
		if loaded:
			return loaded
	var abs_path := ProjectSettings.globalize_path(res_path)
	if FileAccess.file_exists(abs_path) and res_path.to_lower().ends_with(".wav"):
		var wav := AudioStreamWAV.load_from_file(abs_path)
		if wav:
			return wav
	return null


func _setup_bgm() -> void:
	_bgm_stream = load(BGM_PATH) as AudioStream
	if _bgm_stream is AudioStreamWAV:
		var wav := _bgm_stream as AudioStreamWAV
		wav.loop_mode = AudioStreamWAV.LOOP_FORWARD
		wav.loop_begin = 0
		# Gunakan get_length() * mix_rate agar akurat di semua format kompresi (PCM, ADPCM, QOA)
		var total_frames: int = int(round(wav.get_length() * float(wav.mix_rate)))
		if total_frames > 0:
			wav.loop_end = total_frames

	_bgm_player = AudioStreamPlayer.new()
	_bgm_player.name = "BgmPlayer"
	_bgm_player.stream = _bgm_stream
	_bgm_player.volume_db = -30.0
	_bgm_player.finished.connect(_on_bgm_finished)
	add_child(_bgm_player)

	if autoplay_bgm and _bgm_stream and not is_bgm_muted:
		start_bgm(true)


func start_bgm(fade_in: bool = true) -> void:
	if not _bgm_player or not _bgm_stream:
		return
	if is_bgm_muted:
		return
	if not _bgm_player.playing:
		_bgm_player.volume_db = -28.0 if fade_in else BGM_DEFAULT_VOLUME_DB
		_bgm_player.play()
	if fade_in:
		var tw := create_tween()
		tw.tween_property(_bgm_player, "volume_db", BGM_DEFAULT_VOLUME_DB, 1.4).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)


func _on_bgm_finished() -> void:
	# Fallback loop jika loop hardware tidak memicu ulang
	if not is_bgm_muted and _bgm_player and _bgm_stream:
		_bgm_player.play()


func play(sfx_name: String, volume_db: float = -2.0, pitch_variance: float = 0.06) -> void:
	play_pitched(sfx_name, volume_db, 1.0, pitch_variance)


func play_pitched(sfx_name: String, volume_db: float = -2.0, base_pitch: float = 1.0, pitch_variance: float = 0.06) -> void:
	if is_muted or _players.is_empty():
		return
	var stream: AudioStream = _streams.get(sfx_name, null)
	if stream == null:
		return

	var player: AudioStreamPlayer = _players[_next_player_idx]
	_next_player_idx = (_next_player_idx + 1) % _players.size()
	player.stream = stream
	player.volume_db = volume_db
	player.pitch_scale = maxf(0.25, base_pitch + (randf_range(-pitch_variance, pitch_variance) if pitch_variance > 0.0 else 0.0))
	player.play()


func toggle_mute() -> bool:
	set_muted(not is_muted)
	return is_muted


func set_muted(muted: bool) -> void:
	is_muted = muted
	mute_changed.emit(is_muted)


func toggle_bgm_mute() -> bool:
	set_bgm_muted(not is_bgm_muted)
	return is_bgm_muted


func set_bgm_muted(muted: bool) -> void:
	is_bgm_muted = muted
	if _bgm_player:
		if is_bgm_muted:
			_bgm_player.stop()
		else:
			start_bgm(true)
	bgm_mute_changed.emit(is_bgm_muted)
