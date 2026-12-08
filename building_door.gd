extends Area2D
class_name BuildingDoor

## Modular pintu bangunan dengan deteksi jarak (Area2D di depan pintu) + klik/tap langsung.
## Mendukung pintu masuk ke interior maupun pintu keluar kembali ke Kampung.

@export var door_id: String = "indomaret_masuk"
@export var is_exit_door: bool = false
@export var target_scene_path: String = "res://indomaret_interior.tscn"
@export var location_title: String = "INDO MARKET"
@export var prompt_text: String = "Masuk Indo Market"
@export var prompt_subtext: String = "Klik / Tap Pintu"
@export var badge_color: Color = Color(0.08, 0.28, 0.66, 0.94)
@export var badge_border_color: Color = Color(0.99, 0.82, 0.24, 1.0)
@export var prompt_offset: Vector2 = Vector2(0.0, -158.0)
@export var click_rect_local: Rect2 = Rect2(-72.0, -162.0, 144.0, 206.0)
@export var far_click_rect_local: Rect2 = Rect2(-44.0, -152.0, 88.0, 134.0)
@export var door_open_overlay_path: NodePath = ^""
@export var return_position_offset: Vector2 = Vector2(0.0, 14.0)
@export var return_facing: Vector2 = Vector2.DOWN
@export var chime_sfx_name: String = "indomaret_chime"
@export var slide_sfx_name: String = "door_slide"

var player_in_zone: bool = false
var _current_player: Node2D = null
var _door_open_overlay: CanvasItem = null
var _prompt_holder: Node2D = null
var _prompt_panel: PanelContainer = null
var _prompt_title_lbl: Label = null
var _prompt_sub_lbl: Label = null
var _prompt_tween: Tween = null
var _overlay_tween: Tween = null
var _last_slide_sfx_ms: int = 0
var _last_hint_ms: int = 0
var _cooldown_until_ms: int = 0

signal door_activated(door: BuildingDoor, player: Node2D)
signal player_proximity_changed(door: BuildingDoor, is_near: bool)


func _ready() -> void:
	add_to_group("building_doors")
	monitoring = true
	monitorable = true

	if not door_open_overlay_path.is_empty():
		_door_open_overlay = get_node_or_null(door_open_overlay_path) as CanvasItem
		if _door_open_overlay:
			_door_open_overlay.visible = true
			_door_open_overlay.modulate.a = 0.0

	_build_prompt_badge()

	body_entered.connect(_on_body_entered)
	body_exited.connect(_on_body_exited)


func _process(_delta: float) -> void:
	if _prompt_holder and _prompt_holder.visible:
		var bob := sin(Time.get_ticks_msec() * 0.006) * 4.0
		_prompt_holder.position = prompt_offset + Vector2(0.0, bob)


func _build_prompt_badge() -> void:
	_prompt_holder = Node2D.new()
	_prompt_holder.name = "DoorPromptBadge"
	_prompt_holder.position = prompt_offset
	_prompt_holder.z_index = 110
	_prompt_holder.z_as_relative = false
	_prompt_holder.visible = false
	_prompt_holder.scale = Vector2(0.85, 0.85)
	_prompt_holder.modulate.a = 0.0
	add_child(_prompt_holder)

	var unshaded_mat := CanvasItemMaterial.new()
	unshaded_mat.light_mode = CanvasItemMaterial.LIGHT_MODE_UNSHADED

	_prompt_panel = PanelContainer.new()
	_prompt_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_prompt_panel.material = unshaded_mat

	var style := StyleBoxFlat.new()
	if is_exit_door and badge_color == Color(0.08, 0.28, 0.66, 0.94):
		style.bg_color = Color(0.76, 0.14, 0.17, 0.94)
	else:
		style.bg_color = badge_color
	style.border_color = badge_border_color
	style.border_width_left = 2
	style.border_width_top = 2
	style.border_width_right = 2
	style.border_width_bottom = 3
	style.corner_radius_top_left = 2
	style.corner_radius_top_right = 2
	style.corner_radius_bottom_left = 2
	style.corner_radius_bottom_right = 2
	style.anti_aliasing = false
	style.content_margin_left = 10
	style.content_margin_right = 10
	style.content_margin_top = 5
	style.content_margin_bottom = 5
	style.shadow_color = Color(0.05, 0.04, 0.09, 0.45)
	style.shadow_size = 2
	style.shadow_offset = Vector2(2, 2)
	_prompt_panel.add_theme_stylebox_override("panel", style)

	var vbox := VBoxContainer.new()
	vbox.alignment = BoxContainer.ALIGNMENT_CENTER
	vbox.add_theme_constant_override("separation", 2)
	vbox.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_prompt_panel.add_child(vbox)

	_prompt_title_lbl = Label.new()
	_prompt_title_lbl.text = prompt_text
	_prompt_title_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_prompt_title_lbl.material = unshaded_mat
	_prompt_title_lbl.add_theme_font_size_override("font_size", 12)
	_prompt_title_lbl.add_theme_color_override("font_color", Color(1.0, 0.98, 0.90))
	_prompt_title_lbl.add_theme_color_override("font_outline_color", Color(0.10, 0.06, 0.08))
	_prompt_title_lbl.add_theme_constant_override("outline_size", 3)
	_prompt_title_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	vbox.add_child(_prompt_title_lbl)

	if not prompt_subtext.is_empty():
		_prompt_sub_lbl = Label.new()
		_prompt_sub_lbl.text = prompt_subtext
		_prompt_sub_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		_prompt_sub_lbl.material = unshaded_mat
		_prompt_sub_lbl.add_theme_font_size_override("font_size", 12)
		_prompt_sub_lbl.add_theme_color_override("font_color", Color(1.0, 0.91, 0.45))
		_prompt_sub_lbl.add_theme_color_override("font_outline_color", Color(0.10, 0.06, 0.08))
		_prompt_sub_lbl.add_theme_constant_override("outline_size", 2)
		_prompt_sub_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
		vbox.add_child(_prompt_sub_lbl)

	_prompt_holder.add_child(_prompt_panel)
	_center_prompt_panel()


func _center_prompt_panel() -> void:
	if not _prompt_panel:
		return
	var min_sz := _prompt_panel.get_combined_minimum_size()
	_prompt_panel.size = min_sz
	_prompt_panel.position = Vector2(-min_sz.x * 0.5, -min_sz.y)


func _is_player_body(body: Node) -> bool:
	return body is CharacterBody2D and (body.is_in_group("player") or body.has_method("lakukan_aksi_petak"))


func _on_body_entered(body: Node2D) -> void:
	if not _is_player_body(body):
		return
	_current_player = body
	_set_player_in_zone(true, true)


func _on_body_exited(body: Node2D) -> void:
	if body != _current_player:
		return
	_current_player = null
	_set_player_in_zone(false, true)


func _set_player_in_zone(is_near: bool, play_fx: bool) -> void:
	if player_in_zone == is_near:
		return
	player_in_zone = is_near
	player_proximity_changed.emit(self, is_near)

	if _prompt_holder:
		_center_prompt_panel()
		if _prompt_tween and _prompt_tween.is_valid():
			_prompt_tween.kill()
		_prompt_tween = create_tween()
		if is_near:
			_prompt_holder.visible = true
			_prompt_tween.tween_property(_prompt_holder, "modulate:a", 1.0, 0.16).set_ease(Tween.EASE_OUT)
			_prompt_tween.parallel().tween_property(_prompt_holder, "scale", Vector2.ONE, 0.18).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		else:
			_prompt_tween.tween_property(_prompt_holder, "modulate:a", 0.0, 0.14).set_ease(Tween.EASE_IN)
			_prompt_tween.parallel().tween_property(_prompt_holder, "scale", Vector2(0.85, 0.85), 0.14)
			_prompt_tween.tween_callback(func():
				if not player_in_zone and _prompt_holder:
					_prompt_holder.visible = false
			)

	if _door_open_overlay:
		if _overlay_tween and _overlay_tween.is_valid():
			_overlay_tween.kill()
		_overlay_tween = create_tween()
		_overlay_tween.tween_property(_door_open_overlay, "modulate:a", 1.0 if is_near else 0.0, 0.18).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)

	if play_fx and is_near and not slide_sfx_name.is_empty():
		var now_ms := Time.get_ticks_msec()
		if now_ms - _last_slide_sfx_ms > 450 and now_ms >= _cooldown_until_ms:
			_last_slide_sfx_ms = now_ms
			var sfx := _find_sfx_manager()
			if sfx:
				sfx.play(slide_sfx_name, -7.0, 0.04)


func set_transition_cooldown(duration_ms: int = 400) -> void:
	_cooldown_until_ms = Time.get_ticks_msec() + duration_ms


func reset_zone_state() -> void:
	_current_player = null
	player_in_zone = false
	if _prompt_holder:
		_prompt_holder.visible = false
		_prompt_holder.modulate.a = 0.0
		_prompt_holder.scale = Vector2(0.85, 0.85)
	if _door_open_overlay:
		_door_open_overlay.modulate.a = 0.0


func contains_world_point(world_pos: Vector2) -> bool:
	if not is_inside_tree() or not is_visible_in_tree():
		return false
	var local_pos := to_local(world_pos)
	if click_rect_local.has_point(local_pos):
		return true

	# Izinkan klik langsung pada badge prompt melayang di atas pintu!
	if _prompt_holder and _prompt_holder.visible and _prompt_panel:
		var panel_local := local_pos - _prompt_holder.position
		var panel_rect := Rect2(_prompt_panel.position - Vector2(8.0, 8.0), _prompt_panel.size + Vector2(16.0, 16.0))
		if panel_rect.has_point(panel_local):
			return true
	return false


func contains_door_sprite_point(world_pos: Vector2) -> bool:
	if not is_inside_tree() or not is_visible_in_tree():
		return false
	return far_click_rect_local.has_point(to_local(world_pos))


func can_activate() -> bool:
	if not is_inside_tree() or not is_visible_in_tree() or not monitoring:
		return false
	if Time.get_ticks_msec() < _cooldown_until_ms:
		return false
	return player_in_zone


func activate(player: Node2D) -> bool:
	if not can_activate():
		return false
	set_transition_cooldown(550)
	if _prompt_holder:
		var tw := create_tween()
		tw.tween_property(_prompt_holder, "scale", Vector2(1.12, 1.12), 0.07)
		tw.tween_property(_prompt_holder, "scale", Vector2.ONE, 0.09)
	door_activated.emit(self, player)
	return true


func show_too_far_hint() -> void:
	var now_ms := Time.get_ticks_msec()
	if now_ms - _last_hint_ms < 1000:
		return
	_last_hint_ms = now_ms

	var sfx := _find_sfx_manager()
	if sfx:
		sfx.play("action_denied", -5.5, 0.05)

	var hint := Label.new()
	var hint_mat := CanvasItemMaterial.new()
	hint_mat.light_mode = CanvasItemMaterial.LIGHT_MODE_UNSHADED
	hint.material = hint_mat
	hint.text = "Mendekat ke depan pintu dulu!"
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hint.custom_minimum_size = Vector2(240.0, 24.0)
	hint.z_index = 125
	hint.z_as_relative = false
	hint.add_theme_font_size_override("font_size", 12)
	hint.add_theme_color_override("font_color", Color(1.0, 0.95, 0.72))
	hint.add_theme_color_override("font_outline_color", Color(0.11, 0.08, 0.14))
	hint.add_theme_constant_override("outline_size", 4)
	hint.position = prompt_offset + Vector2(-120.0, -14.0)
	add_child(hint)

	var tw := hint.create_tween()
	tw.tween_property(hint, "position:y", hint.position.y - 26.0, 0.95).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tw.parallel().tween_property(hint, "modulate:a", 0.0, 0.40).set_delay(0.55)
	tw.tween_callback(hint.queue_free)


func get_return_world_position() -> Vector2:
	return global_position + return_position_offset


func _find_sfx_manager() -> SfxManager:
	var scene := get_tree().current_scene
	if scene:
		return scene.get_node_or_null("SfxManager") as SfxManager
	return null
