extends Node
class_name InteriorManager

## Mengelola transisi mulus antara dunia Kampung (eksterior) dan Interior bangunan (mis. Indomaret)
## tanpa mereset kondisi ladang, tanaman, inventaris, maupun BGM.

@export var ground_layer_path: NodePath = ^"../GroundLayer"
@export var ladang_path: NodePath = ^"../Ladang"
@export var selector_path: NodePath = ^"../Selector"
@export var dunia_kampung_path: NodePath = ^"../DuniaKampung"
@export var petani_path: NodePath = ^"../DuniaKampung/petani"
@export var sfx_path: NodePath = ^"../SfxManager"
@export var loadout_ui_path: NodePath = ^"../LoadoutUI"

var is_in_interior: bool = false
var is_transitioning: bool = false

var _root_scene: Node = null
var _ground_layer: Node2D = null
var _ladang: Ladang = null
var _selector: Node2D = null
var _dunia_kampung: Node2D = null
var _petani: CharacterBody2D = null
var _sfx: SfxManager = null
var _loadout_ui: LoadoutUI = null

var _ground_index: int = 0
var _dunia_index: int = 3
var _exterior_detached: bool = false

var _active_interior: Node2D = null
var _active_entry_door: BuildingDoor = null
var _return_world_pos: Vector2 = Vector2(256.0, 272.0)
var _return_facing: Vector2 = Vector2.DOWN

var _fade_layer: CanvasLayer = null
var _fade_rect: ColorRect = null
var _banner_center: CenterContainer = null
var _banner_panel: PanelContainer = null
var _banner_label: Label = null
var _banner_tween: Tween = null

signal entered_interior(interior_node: Node2D, door: BuildingDoor)
signal exited_interior(door: BuildingDoor)


func _ready() -> void:
	_root_scene = get_parent()
	_ground_layer = get_node_or_null(ground_layer_path) as Node2D
	_ladang = get_node_or_null(ladang_path) as Ladang
	_selector = get_node_or_null(selector_path) as Node2D
	_dunia_kampung = get_node_or_null(dunia_kampung_path) as Node2D
	_petani = get_node_or_null(petani_path) as CharacterBody2D
	_sfx = get_node_or_null(sfx_path) as SfxManager
	_loadout_ui = get_node_or_null(loadout_ui_path) as LoadoutUI

	if _ground_layer:
		_ground_index = _ground_layer.get_index()
	if _dunia_kampung:
		_dunia_index = _dunia_kampung.get_index()

	_build_transition_overlay()
	call_deferred("_connect_existing_doors")


func _exit_tree() -> void:
	# Bersihkan node eksterior yang sedang dilepas jika scene root ditutup saat di dalam interior
	if _exterior_detached:
		if is_instance_valid(_ground_layer) and not _ground_layer.is_inside_tree():
			_ground_layer.free()
		if is_instance_valid(_dunia_kampung) and not _dunia_kampung.is_inside_tree():
			_dunia_kampung.free()
		_exterior_detached = false


func _build_transition_overlay() -> void:
	_fade_layer = CanvasLayer.new()
	_fade_layer.name = "TransitionOverlay"
	_fade_layer.layer = 50
	add_child(_fade_layer)

	_fade_rect = ColorRect.new()
	_fade_rect.name = "FadeRect"
	_fade_rect.set_anchors_preset(Control.PRESET_FULL_RECT)
	_fade_rect.color = Color(0.04, 0.04, 0.07, 0.0)
	_fade_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_fade_layer.add_child(_fade_rect)

	# Banner nama lokasi ringkas di atas layar saat masuk/keluar ruangan
	var banner_anchor := Control.new()
	banner_anchor.set_anchors_preset(Control.PRESET_TOP_WIDE)
	banner_anchor.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_fade_layer.add_child(banner_anchor)

	_banner_center = CenterContainer.new()
	_banner_center.set_anchors_preset(Control.PRESET_TOP_WIDE)
	_banner_center.offset_top = 16.0
	_banner_center.offset_bottom = 60.0
	_banner_center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	banner_anchor.add_child(_banner_center)

	_banner_panel = PanelContainer.new()
	_banner_panel.visible = false
	_banner_panel.modulate.a = 0.0
	_banner_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.08, 0.24, 0.56, 0.92)
	style.border_color = Color(0.99, 0.82, 0.24, 1.0)
	style.border_width_left = 2
	style.border_width_top = 2
	style.border_width_right = 2
	style.border_width_bottom = 3
	style.corner_radius_top_left = 2
	style.corner_radius_top_right = 2
	style.corner_radius_bottom_left = 2
	style.corner_radius_bottom_right = 2
	style.anti_aliasing = false
	style.content_margin_left = 18
	style.content_margin_right = 18
	style.content_margin_top = 6
	style.content_margin_bottom = 6
	_banner_panel.add_theme_stylebox_override("panel", style)
	_banner_center.add_child(_banner_panel)

	_banner_label = Label.new()
	_banner_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_banner_label.add_theme_font_size_override("font_size", 12)
	_banner_label.add_theme_color_override("font_color", Color(1.0, 0.98, 0.90))
	_banner_label.add_theme_color_override("font_outline_color", Color(0.07, 0.05, 0.11))
	_banner_label.add_theme_constant_override("outline_size", 3)
	_banner_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_banner_panel.add_child(_banner_label)


func _connect_existing_doors() -> void:
	for node in get_tree().get_nodes_in_group("building_doors"):
		if node is BuildingDoor:
			register_door(node)


func register_door(door: BuildingDoor) -> void:
	if not door:
		return
	if not door.door_activated.is_connected(_on_door_activated):
		door.door_activated.connect(_on_door_activated)


func _on_door_activated(door: BuildingDoor, _player: Node2D) -> void:
	if is_transitioning:
		return
	if door.is_exit_door:
		exit_interior(door)
	else:
		enter_interior(door)


func enter_interior(door: BuildingDoor) -> void:
	if is_transitioning or is_in_interior or not door or not _petani or not _root_scene:
		return
	if door.target_scene_path.is_empty():
		return

	var packed := load(door.target_scene_path) as PackedScene
	if not packed:
		push_error("InteriorManager: Gagal memuat scene interior '%s'" % door.target_scene_path)
		return

	is_transitioning = true
	_active_entry_door = door
	_return_world_pos = door.get_return_world_position()
	_return_facing = door.return_facing

	# Tutup kotak tas atau toko jika sedang terbuka
	if _loadout_ui and _loadout_ui.is_storage_open:
		_loadout_ui.toggle_storage_panel()
	var shop_ui := _root_scene.get_node_or_null("ShopUI")
	if shop_ui and shop_ui.get("is_open") == true and shop_ui.has_method("close_shop"):
		shop_ui.call("close_shop")
	var land_ui := _root_scene.get_node_or_null("LandExpansionUI")
	if land_ui and land_ui.get("is_open") == true and land_ui.has_method("close_panel"):
		land_ui.call("close_panel")

	if _petani.has_method("set_transition_locked"):
		_petani.set_transition_locked(true)

	if _sfx and not door.chime_sfx_name.is_empty():
		_sfx.play(door.chime_sfx_name, -2.5, 0.02)

	# 1. Fade Out ke hitam
	await _fade_to(1.0, 0.22)

	# 2. Instansiasi interior Indomaret & pasang ke root scene
	var interior_instance := packed.instantiate() as Node2D
	if not interior_instance:
		is_transitioning = false
		if _petani.has_method("set_transition_locked"):
			_petani.set_transition_locked(false)
		await _fade_to(0.0, 0.20)
		return

	_active_interior = interior_instance
	_root_scene.add_child(_active_interior)
	_root_scene.move_child(_active_interior, 0)

	# 3. Reparent petani ke dalam YSort interior agar Y-sorting rak & kasir akurat!
	var y_sort_target: Node2D = _active_interior
	if _active_interior.has_method("get_y_sort_container"):
		var container: Node2D = _active_interior.get_y_sort_container()
		if container:
			y_sort_target = container
	_petani.reparent(y_sort_target, false)

	# 4. Lepas sementara dunia eksterior (tanpa menghapus datanya!)
	if _active_entry_door:
		_active_entry_door.reset_zone_state()

	if _ground_layer and _ground_layer.get_parent() == _root_scene:
		_root_scene.remove_child(_ground_layer)
	if _dunia_kampung and _dunia_kampung.get_parent() == _root_scene:
		_root_scene.remove_child(_dunia_kampung)
	_exterior_detached = true

	if _ladang:
		_ladang.visible = false
		_ladang.process_mode = Node.PROCESS_MODE_DISABLED
	if _selector:
		_selector.visible = false

	# 5. Posisikan petani di titik masuk interior menghadap ke atas (ke dalam toko)
	var spawn_pos := Vector2(480.0, 488.0)
	if _active_interior.has_method("get_spawn_world_position"):
		spawn_pos = _active_interior.get_spawn_world_position()

	_petani.global_position = spawn_pos
	_petani.velocity = Vector2.ZERO
	_petani.set("facing_direction", Vector2.UP)
	if _petani.has_method("set_interior_mode"):
		_petani.set_interior_mode(true, _active_interior)

	var cam := _petani.get_node_or_null("Camera2D") as Camera2D
	if cam:
		if _active_interior.has_method("get_camera_bounds"):
			var bounds: Rect2i = _active_interior.get_camera_bounds()
			cam.limit_left = bounds.position.x
			cam.limit_top = bounds.position.y
			cam.limit_right = bounds.end.x
			cam.limit_bottom = bounds.end.y
		cam.reset_smoothing()

	# Hubungkan pintu keluar interior
	if _active_interior.has_method("get_exit_door"):
		var exit_door: BuildingDoor = _active_interior.get_exit_door()
		if exit_door:
			register_door(exit_door)
			exit_door.set_transition_cooldown(450)

	is_in_interior = true

	# 6. Fade In masuk ruangan Indomaret!
	await _fade_to(0.0, 0.24)

	if _petani.has_method("set_transition_locked"):
		_petani.set_transition_locked(false)

	is_transitioning = false
	var banner_title := door.location_title if not door.location_title.is_empty() else "INTERIOR"
	_show_location_banner(banner_title, door.badge_color)

	if _active_interior and _active_interior.has_method("show_welcome_greeting"):
		_active_interior.show_welcome_greeting()

	entered_interior.emit(_active_interior, door)


func exit_interior(exit_door: BuildingDoor) -> void:
	if is_transitioning or not is_in_interior or not _petani or not _root_scene:
		return

	is_transitioning = true

	if _loadout_ui and _loadout_ui.is_storage_open:
		_loadout_ui.toggle_storage_panel()
	var shop_ui := _root_scene.get_node_or_null("ShopUI")
	if shop_ui and shop_ui.get("is_open") == true and shop_ui.has_method("close_shop"):
		shop_ui.call("close_shop")
	var land_ui := _root_scene.get_node_or_null("LandExpansionUI")
	if land_ui and land_ui.get("is_open") == true and land_ui.has_method("close_panel"):
		land_ui.call("close_panel")

	if _petani.has_method("set_transition_locked"):
		_petani.set_transition_locked(true)

	if _sfx and exit_door and not exit_door.chime_sfx_name.is_empty():
		_sfx.play(exit_door.chime_sfx_name, -3.5, 0.02)

	# 1. Fade Out ke hitam
	await _fade_to(1.0, 0.22)

	# 2. Pasang kembali eksterior Kampungku dengan seluruh state utuh
	if _dunia_kampung and not _dunia_kampung.is_inside_tree():
		_root_scene.add_child(_dunia_kampung)
	if _dunia_kampung:
		_petani.reparent(_dunia_kampung, false)

	if is_instance_valid(_active_interior):
		if _active_interior.get_parent() == _root_scene:
			_root_scene.remove_child(_active_interior)
		_active_interior.queue_free()
	_active_interior = null

	if _ground_layer and not _ground_layer.is_inside_tree():
		_root_scene.add_child(_ground_layer)
	if _ground_layer:
		_root_scene.move_child(_ground_layer, mini(_ground_index, _root_scene.get_child_count() - 1))
	if _dunia_kampung:
		_root_scene.move_child(_dunia_kampung, mini(_dunia_index, _root_scene.get_child_count() - 1))
	_exterior_detached = false

	if _ladang:
		_ladang.visible = true
		_ladang.process_mode = Node.PROCESS_MODE_INHERIT

	_petani.global_position = _return_world_pos
	_petani.velocity = Vector2.ZERO
	_petani.set("facing_direction", _return_facing)
	if _petani.has_method("set_interior_mode"):
		_petani.set_interior_mode(false, null)

	var cam := _petani.get_node_or_null("Camera2D") as Camera2D
	if cam:
		cam.limit_left = -10000000
		cam.limit_top = -10000000
		cam.limit_right = 10000000
		cam.limit_bottom = 10000000
		cam.reset_smoothing()

	if _active_entry_door and is_instance_valid(_active_entry_door):
		_active_entry_door.set_transition_cooldown(450)

	is_in_interior = false

	# 4. Fade In kembali ke Kampungku
	await _fade_to(0.0, 0.24)

	if _petani.has_method("set_transition_locked"):
		_petani.set_transition_locked(false)

	is_transitioning = false
	_show_location_banner("KAMPUNGKU", Color(0.18, 0.44, 0.22, 0.92))
	exited_interior.emit(exit_door)


func _fade_to(target_alpha: float, duration: float) -> void:
	if not _fade_rect:
		return
	_fade_rect.mouse_filter = Control.MOUSE_FILTER_STOP if target_alpha > 0.01 else Control.MOUSE_FILTER_IGNORE
	var tw := create_tween()
	tw.tween_property(_fade_rect, "color:a", target_alpha, duration).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	await tw.finished
	if target_alpha <= 0.01:
		_fade_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE


func get_safe_exterior_position() -> Vector2:
	if is_in_interior:
		return _return_world_pos
	if _petani:
		return _petani.global_position
	return _return_world_pos


func get_safe_exterior_facing() -> Vector2:
	if is_in_interior:
		return _return_facing
	if _petani:
		var f = _petani.get("facing_direction")
		if f is Vector2 and f.length_squared() > 0.01:
			return f
	return Vector2.DOWN


func perform_sleep_transition(on_midnight: Callable, wake_banner: String = "") -> void:
	if is_transitioning:
		return
	is_transitioning = true
	if _petani and _petani.has_method("set_transition_locked"):
		_petani.set_transition_locked(true)

	await _fade_to(1.0, 0.35)
	if on_midnight.is_valid():
		on_midnight.call()
	await get_tree().create_timer(0.25).timeout
	await _fade_to(0.0, 0.35)

	if _petani and _petani.has_method("set_transition_locked"):
		_petani.set_transition_locked(false)
	is_transitioning = false
	if not wake_banner.is_empty():
		_show_location_banner(wake_banner, Color(0.45, 0.25, 0.12, 0.95))


func perform_sleep_with_summary(on_midnight: Callable, summary_ui: Node, on_wake: Callable = Callable(), wake_banner: String = "") -> void:
	if is_transitioning:
		return
	is_transitioning = true
	if _loadout_ui and _loadout_ui.is_storage_open:
		_loadout_ui.toggle_storage_panel()
	if _petani and _petani.has_method("set_transition_locked"):
		_petani.set_transition_locked(true)

	await _fade_to(1.0, 0.35)
	if on_midnight.is_valid():
		on_midnight.call()

	if summary_ui and summary_ui.get("is_open") == true and summary_ui.has_signal("summary_closed"):
		await summary_ui.summary_closed
	else:
		await get_tree().create_timer(0.25).timeout

	await _fade_to(0.0, 0.35)

	if _petani and _petani.has_method("set_transition_locked"):
		_petani.set_transition_locked(false)
	is_transitioning = false
	if on_wake.is_valid():
		on_wake.call()
	if not wake_banner.is_empty():
		_show_location_banner(wake_banner, Color(0.45, 0.25, 0.12, 0.95))


func _show_location_banner(title: String, bg_color: Color) -> void:
	if not _banner_panel or not _banner_label:
		return
	if _banner_center:
		var vp_w := get_viewport().get_visible_rect().size.x
		var top_y := 118.0 if vp_w < 880.0 else 16.0
		_banner_center.offset_top = top_y
		_banner_center.offset_bottom = top_y + 44.0
	var sb := _banner_panel.get_theme_stylebox("panel")
	if sb is StyleBoxFlat:
		(sb as StyleBoxFlat).bg_color = bg_color
	_banner_label.text = title
	_banner_panel.visible = true
	_banner_panel.modulate.a = 0.0

	if _banner_tween and _banner_tween.is_valid():
		_banner_tween.kill()
	_banner_tween = create_tween()
	_banner_tween.tween_property(_banner_panel, "modulate:a", 1.0, 0.20)
	_banner_tween.tween_interval(1.55)
	_banner_tween.tween_property(_banner_panel, "modulate:a", 0.0, 0.35)
	_banner_tween.tween_callback(func():
		if _banner_panel:
			_banner_panel.visible = false
	)
