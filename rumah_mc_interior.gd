extends Node2D
class_name RumahMcInterior

## Controller interior Rumah MC ("Rumahku"):
## - Ruangan rumah desa yang hangat dengan kasur, dapur, meja makan, lemari penyimpanan, & TV retro.
## - Semua properti utama bisa diklik saat didekati (istirahat, buka kotak tas, cek dapur/TV).

const TV_MESSAGES: Array[String] = [
	"TV Kampung: Besok diprediksi cerah!\nCocok untuk menanam Padi & Cabai.",
	"Berita Desa: Hasil panen kampung tahun ini\nmelimpah berkat petani rajin!",
	"Tips Bertani: Menyiram petak ladang bikin\ntanaman tumbuh 2x lebih cepat!",
]

@onready var y_sort_root: Node2D = $InteriorYSort
@onready var spawn_masuk: Marker2D = $SpawnMasuk
@onready var pintu_keluar: BuildingDoor = $PintuKeluar
@onready var kasur_zone: Area2D = $KasurZone
@onready var lemari_zone: Area2D = $LemariZone
@onready var dapur_zone: Area2D = $DapurZone
@onready var tv_zone: Area2D = $TvZone

var _near_spot: String = ""
var _tv_idx: int = 0
var _hint_holder: Node2D = null
var _hint_label: Label = null
var _toast_holder: Node2D = null
var _toast_panel: PanelContainer = null
var _toast_label: Label = null
var _toast_timer: float = 0.0


func _ready() -> void:
	if kasur_zone:
		kasur_zone.body_entered.connect(_on_zone_entered.bind("kasur"))
		kasur_zone.body_exited.connect(_on_zone_exited.bind("kasur"))
	if lemari_zone:
		lemari_zone.body_entered.connect(_on_zone_entered.bind("lemari"))
		lemari_zone.body_exited.connect(_on_zone_exited.bind("lemari"))
	if dapur_zone:
		dapur_zone.body_entered.connect(_on_zone_entered.bind("dapur"))
		dapur_zone.body_exited.connect(_on_zone_exited.bind("dapur"))
	if tv_zone:
		tv_zone.body_entered.connect(_on_zone_entered.bind("tv"))
		tv_zone.body_exited.connect(_on_zone_exited.bind("tv"))

	_build_home_ui()


func _process(delta: float) -> void:
	if _hint_holder and _hint_holder.visible:
		_hint_holder.position.y = _get_spot_hint_pos(_near_spot).y + sin(Time.get_ticks_msec() * 0.007) * 3.0

	if _toast_timer > 0.0:
		_toast_timer -= delta
		if _toast_timer <= 0.0 and _toast_holder:
			var tw := create_tween()
			tw.tween_property(_toast_holder, "modulate:a", 0.0, 0.22)
			tw.tween_callback(func():
				if _toast_timer <= 0.0 and _toast_holder:
					_toast_holder.visible = false
			)


func get_y_sort_container() -> Node2D:
	return y_sort_root


func get_spawn_world_position() -> Vector2:
	if spawn_masuk:
		return spawn_masuk.global_position
	return Vector2(384.0, 424.0)


func get_exit_door() -> BuildingDoor:
	return pintu_keluar


func get_camera_bounds() -> Rect2i:
	return Rect2i(-120, -210, 1008, 840)


func show_welcome_greeting() -> void:
	_show_toast(Vector2(384.0, 340.0), "Ah, nyamannya pulang ke rumah sendiri!", 2.6)


func try_interact_at_world_pos(world_pos: Vector2) -> bool:
	if _near_spot.is_empty():
		return false
	var local_pos := to_local(world_pos)
	var spot_rect := _get_spot_click_rect(_near_spot)
	if spot_rect.has_point(local_pos):
		_trigger_spot_interaction(_near_spot)
		return true
	return false


func try_interact_nearby() -> bool:
	if _near_spot.is_empty():
		return false
	_trigger_spot_interaction(_near_spot)
	return true


func _trigger_spot_interaction(spot: String) -> void:
	var scene := get_tree().current_scene
	var sfx: SfxManager = scene.get_node_or_null("SfxManager") as SfxManager if scene else null
	var tw_mgr: TimeWeatherManager = scene.get_node_or_null("TimeWeatherManager") as TimeWeatherManager if scene else null
	var int_mgr: InteriorManager = scene.get_node_or_null("InteriorManager") as InteriorManager if scene else null

	match spot:
		"kasur":
			if sfx:
				sfx.play("harvest_pop", -4.0, 0.03)
			if tw_mgr and int_mgr and not int_mgr.is_transitioning:
				int_mgr.perform_sleep_transition(func():
					tw_mgr.sleep_until_morning()
					_show_toast(
						Vector2(148.0, 32.0),
						"Selamat pagi! %s (Hari %d)\nCuaca hari ini: %s" % [tw_mgr.get_day_name(), tw_mgr.day_number, tw_mgr.get_weather_name()],
						3.8
					)
				, "SELAMAT PAGI!")
			else:
				_show_toast(Vector2(138.0, 32.0), "Rebahan sebentar di kasur...\nTenaga & semangat segar kembali!", 3.2)
		"lemari":
			if scene:
				var loadout_ui := scene.get_node_or_null("LoadoutUI") as LoadoutUI
				if loadout_ui and not loadout_ui.is_storage_open:
					loadout_ui.toggle_storage_panel()
					return
			if sfx:
				sfx.play("ui_open", -3.0, 0.04)
			_show_toast(Vector2(114.0, 250.0), "Lemari penyimpanan peralatan & hasil panen.", 2.6)
		"dapur":
			if sfx:
				sfx.play("ui_click", -3.0, 0.05)
			_show_toast(Vector2(624.0, 20.0), "Aroma teh hangat & nasi goreng kampung!\nBikin betah di rumah.", 3.2)
		"tv":
			if sfx:
				sfx.play("ui_click", -3.0, 0.05)
			var msg := ""
			if tw_mgr and (_tv_idx % 2 == 0):
				var next_w_name := tw_mgr.get_weather_name(tw_mgr.tomorrow_weather)
				msg = "Prakiraan Cuaca TV Kampung:\nBesok diprediksi %s!" % next_w_name
			else:
				msg = TV_MESSAGES[_tv_idx % TV_MESSAGES.size()]
			_tv_idx += 1
			_show_toast(Vector2(624.0, 332.0), msg, 3.6)


func _get_spot_click_rect(spot: String) -> Rect2:
	match spot:
		"kasur":
			return Rect2(Vector2(20.0, 12.0), Vector2(196.0, 148.0))
		"lemari":
			return Rect2(Vector2(24.0, 256.0), Vector2(136.0, 128.0))
		"dapur":
			return Rect2(Vector2(520.0, -8.0), Vector2(236.0, 118.0))
		"tv":
			return Rect2(Vector2(564.0, 338.0), Vector2(184.0, 134.0))
	return Rect2()


func _get_spot_hint_pos(spot: String) -> Vector2:
	match spot:
		"kasur":
			return Vector2(114.0, 16.0)
		"lemari":
			return Vector2(92.0, 254.0)
		"dapur":
			return Vector2(636.0, -8.0)
		"tv":
			return Vector2(656.0, 336.0)
	return Vector2.ZERO


func _get_spot_hint_text(spot: String) -> String:
	match spot:
		"kasur":
			return "Tidur s/d Pagi (Klik)"
		"lemari":
			return "Buka Kotak Tas (Klik)"
		"dapur":
			return "Cek Dapur (Klik)"
		"tv":
			return "Prakiraan Cuaca (Klik)"
	return ""


func _build_home_ui() -> void:
	_hint_holder = Node2D.new()
	_hint_holder.z_index = 42
	_hint_holder.visible = false
	add_child(_hint_holder)

	_hint_label = Label.new()
	_hint_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_hint_label.position = Vector2(-80.0, -14.0)
	_hint_label.custom_minimum_size = Vector2(160.0, 24.0)
	_hint_label.add_theme_font_size_override("font_size", 12)
	_hint_label.add_theme_color_override("font_color", Color(1.0, 0.96, 0.68))
	_hint_label.add_theme_color_override("font_outline_color", Color(0.18, 0.09, 0.04))
	_hint_label.add_theme_constant_override("outline_size", 3)
	_hint_holder.add_child(_hint_label)

	_toast_holder = Node2D.new()
	_toast_holder.z_index = 46
	_toast_holder.visible = false
	add_child(_toast_holder)

	_toast_panel = PanelContainer.new()
	_toast_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.99, 0.96, 0.89, 0.96)
	style.border_color = Color(0.45, 0.25, 0.12, 1.0)
	style.border_width_left = 2
	style.border_width_top = 2
	style.border_width_right = 2
	style.border_width_bottom = 3
	style.corner_radius_top_left = 2
	style.corner_radius_top_right = 2
	style.corner_radius_bottom_left = 2
	style.corner_radius_bottom_right = 2
	style.anti_aliasing = false
	style.content_margin_left = 12
	style.content_margin_right = 12
	style.content_margin_top = 7
	style.content_margin_bottom = 7
	_toast_panel.add_theme_stylebox_override("panel", style)
	_toast_holder.add_child(_toast_panel)

	_toast_label = Label.new()
	_toast_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_toast_label.add_theme_font_size_override("font_size", 12)
	_toast_label.add_theme_color_override("font_color", Color(0.22, 0.12, 0.06))
	_toast_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_toast_panel.add_child(_toast_label)


func _show_toast(pos: Vector2, msg: String, duration: float = 3.0) -> void:
	if not _toast_holder or not _toast_label or not _toast_panel:
		return
	_toast_holder.position = pos
	_toast_label.text = msg
	var min_sz := _toast_panel.get_combined_minimum_size()
	_toast_panel.size = min_sz
	_toast_panel.position = Vector2(-min_sz.x * 0.5, -min_sz.y)

	_toast_holder.visible = true
	_toast_holder.modulate.a = 0.0
	_toast_holder.scale = Vector2(0.86, 0.86)
	_toast_timer = duration

	var tw := create_tween()
	tw.tween_property(_toast_holder, "modulate:a", 1.0, 0.15)
	tw.parallel().tween_property(_toast_holder, "scale", Vector2.ONE, 0.18).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _is_player(body: Node) -> bool:
	return body is CharacterBody2D and (body.is_in_group("player") or body.has_method("lakukan_aksi_petak"))


func _on_zone_entered(body: Node2D, spot: String) -> void:
	if not _is_player(body):
		return
	_near_spot = spot
	if _hint_holder and _hint_label:
		_hint_label.text = _get_spot_hint_text(spot)
		_hint_holder.position = _get_spot_hint_pos(spot)
		_hint_holder.visible = true


func _on_zone_exited(body: Node2D, spot: String) -> void:
	if not _is_player(body):
		return
	if _near_spot == spot:
		_near_spot = ""
		if _hint_holder:
			_hint_holder.visible = false
