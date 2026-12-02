extends Node2D
class_name IndomaretInterior

## Controller interior Indomaret Kampung:
## - Menyediakan node Y-sort, titik spawn masuk, pintu keluar, dan interaksi ramah dengan Kasir.

const KASIR_GREETINGS: Array[String] = [
	"Selamat datang di Indomaret!\nSelamat berbelanja!",
	"Minuman dingin ada di kulkas kanan ya,\nsegar buat habis dari ladang!",
	"Promo hemat hari ini!\nSnack & sembako lengkap di rak tengah.",
	"Terima kasih sudah mampir di\nIndomaret Kampung!",
]

@onready var y_sort_root: Node2D = $InteriorYSort
@onready var spawn_masuk: Marker2D = $SpawnMasuk
@onready var pintu_keluar: BuildingDoor = $PintuKeluar
@onready var kasir_sprite: Sprite2D = $InteriorYSort/KasirNPC/Sprite2D
@onready var kasir_zone: Area2D = $KasirZone

var _player_near_kasir: bool = false
var _greeting_idx: int = 0
var _bubble_holder: Node2D = null
var _bubble_label: Label = null
var _bubble_panel: PanelContainer = null
var _bubble_timer: float = 0.0
var _kasir_hint_label: Label = null


func _ready() -> void:
	if kasir_zone:
		kasir_zone.body_entered.connect(_on_kasir_zone_entered)
		kasir_zone.body_exited.connect(_on_kasir_zone_exited)

	_build_kasir_ui()


func _process(delta: float) -> void:
	# Animasi napas halus NPC Kasir
	if kasir_sprite:
		var t := Time.get_ticks_msec() * 0.004
		kasir_sprite.scale = Vector2(1.0 + sin(t) * 0.015, 1.0 - sin(t) * 0.02)

	if _kasir_hint_label and _kasir_hint_label.visible:
		_kasir_hint_label.position.y = -114.0 + sin(Time.get_ticks_msec() * 0.007) * 3.0

	if _bubble_timer > 0.0:
		_bubble_timer -= delta
		if _bubble_timer <= 0.0 and _bubble_holder:
			var tw := create_tween()
			tw.tween_property(_bubble_holder, "modulate:a", 0.0, 0.22)
			tw.tween_callback(func():
				if _bubble_timer <= 0.0 and _bubble_holder:
					_bubble_holder.visible = false
			)


func get_y_sort_container() -> Node2D:
	return y_sort_root


func get_spawn_world_position() -> Vector2:
	if spawn_masuk:
		return spawn_masuk.global_position
	return Vector2(480.0, 488.0)


func get_exit_door() -> BuildingDoor:
	return pintu_keluar


func get_camera_bounds() -> Rect2i:
	# Batas kamera rapi mengelilingi ruangan Indomaret
	return Rect2i(-120, -210, 1200, 920)


func show_welcome_greeting() -> void:
	_show_kasir_bubble("Selamat datang di Indomaret!\nSilakan lihat-lihat dulu ya!", 3.2)


func try_interact_at_world_pos(world_pos: Vector2) -> bool:
	if not _player_near_kasir:
		return false
	# Cek apakah klik mengarah ke Kasir atau Meja Kasir
	var kasir_rect := Rect2(Vector2(28.0, 12.0), Vector2(256.0, 184.0))
	if kasir_rect.has_point(to_local(world_pos)):
		interact_with_kasir()
		return true
	return false


func try_interact_nearby() -> bool:
	if _player_near_kasir:
		interact_with_kasir()
		return true
	return false


func interact_with_kasir() -> void:
	var msg := KASIR_GREETINGS[_greeting_idx % KASIR_GREETINGS.size()]
	_greeting_idx += 1
	_show_kasir_bubble(msg, 3.6)

	var scene := get_tree().current_scene
	if scene:
		var sfx := scene.get_node_or_null("SfxManager") as SfxManager
		if sfx:
			sfx.play("ui_click", -3.0, 0.06)


func _build_kasir_ui() -> void:
	var kasir_node := get_node_or_null("InteriorYSort/KasirNPC") as Node2D
	if not kasir_node:
		return

	_kasir_hint_label = Label.new()
	_kasir_hint_label.text = "Sapa Kasir (Klik)"
	_kasir_hint_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_kasir_hint_label.position = Vector2(-58.0, -114.0)
	_kasir_hint_label.z_index = 40
	_kasir_hint_label.visible = false
	_kasir_hint_label.add_theme_font_size_override("font_size", 12)
	_kasir_hint_label.add_theme_color_override("font_color", Color(1.0, 0.95, 0.55))
	_kasir_hint_label.add_theme_color_override("font_outline_color", Color(0.08, 0.06, 0.14))
	_kasir_hint_label.add_theme_constant_override("outline_size", 3)
	kasir_node.add_child(_kasir_hint_label)

	_bubble_holder = Node2D.new()
	_bubble_holder.position = Vector2(0.0, -122.0)
	_bubble_holder.z_index = 46
	_bubble_holder.visible = false
	kasir_node.add_child(_bubble_holder)

	_bubble_panel = PanelContainer.new()
	_bubble_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.99, 0.98, 0.94, 0.96)
	style.border_color = Color(0.08, 0.32, 0.72, 1.0)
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
	_bubble_panel.add_theme_stylebox_override("panel", style)
	_bubble_holder.add_child(_bubble_panel)

	_bubble_label = Label.new()
	_bubble_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_bubble_label.add_theme_font_size_override("font_size", 12)
	_bubble_label.add_theme_color_override("font_color", Color(0.11, 0.14, 0.24))
	_bubble_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_bubble_panel.add_child(_bubble_label)


func _show_kasir_bubble(msg: String, duration: float = 3.2) -> void:
	if not _bubble_holder or not _bubble_label or not _bubble_panel:
		return
	_bubble_label.text = msg
	var min_sz := _bubble_panel.get_combined_minimum_size()
	_bubble_panel.size = min_sz
	_bubble_panel.position = Vector2(-min_sz.x * 0.5, -min_sz.y)

	_bubble_holder.visible = true
	_bubble_holder.modulate.a = 0.0
	_bubble_holder.scale = Vector2(0.86, 0.86)
	_bubble_timer = duration

	var tw := create_tween()
	tw.tween_property(_bubble_holder, "modulate:a", 1.0, 0.15)
	tw.parallel().tween_property(_bubble_holder, "scale", Vector2.ONE, 0.18).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _on_kasir_zone_entered(body: Node2D) -> void:
	if body is CharacterBody2D and (body.is_in_group("player") or body.has_method("lakukan_aksi_petak")):
		_player_near_kasir = true
		if _kasir_hint_label:
			_kasir_hint_label.visible = true


func _on_kasir_zone_exited(body: Node2D) -> void:
	if body is CharacterBody2D and (body.is_in_group("player") or body.has_method("lakukan_aksi_petak")):
		_player_near_kasir = false
		if _kasir_hint_label:
			_kasir_hint_label.visible = false
