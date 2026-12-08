extends Node2D
class_name AlfamartInterior

## Controller interior Betamart Kampung:
## - Tata letak khas Betamart (Kasir kanan atas, Sudut Kopi, Kulkas Minuman, Rak Promo).
## - Mendukung interaksi Toko & bubble chat Kasir yang tidak terpotong dinding.

const NPC_BUBBLE_SCRIPT: GDScript = preload("res://npc_chat_bubble.gd")

const KASIR_GREETINGS: Array[String] = [
	"Selamat datang di Betamart! Selamat berbelanja!",
	"Promo benih Cabai & Jagung hemat 10% di kasir ya, Kak!",
	"Mau coba kopi hangat & roti di sudut Kopi Pojok sebelah kiri?",
	"Terima kasih sudah mampir di Betamart Kampung!",
]

@onready var y_sort_root: Node2D = $InteriorYSort
@onready var spawn_masuk: Marker2D = $SpawnMasuk
@onready var pintu_keluar: BuildingDoor = $PintuKeluar
@onready var kasir_sprite: Sprite2D = $InteriorYSort/KasirNPC/Sprite2D
@onready var kasir_zone: Area2D = $KasirZone

var _player_near_kasir: bool = false
var _greeting_idx: int = 0
var _chat_bubble: Node2D = null
var _kasir_hint_holder: Node2D = null
var _kasir_hint_panel: PanelContainer = null


func _ready() -> void:
	if kasir_zone:
		kasir_zone.body_entered.connect(_on_kasir_zone_entered)
		kasir_zone.body_exited.connect(_on_kasir_zone_exited)

	_build_kasir_ui()


func _process(_delta: float) -> void:
	if kasir_sprite:
		var t := Time.get_ticks_msec() * 0.004
		kasir_sprite.scale = Vector2(1.0 + sin(t) * 0.015, 1.0 - sin(t) * 0.02)

	if _kasir_hint_holder and _kasir_hint_holder.visible:
		_kasir_hint_holder.position.y = -110.0 + sin(Time.get_ticks_msec() * 0.007) * 2.5


func get_y_sort_container() -> Node2D:
	return y_sort_root


func get_spawn_world_position() -> Vector2:
	if spawn_masuk:
		return spawn_masuk.global_position
	return Vector2(480.0, 488.0)


func get_exit_door() -> BuildingDoor:
	return pintu_keluar


func get_camera_bounds() -> Rect2i:
	return Rect2i(-120, -210, 1200, 920)


func show_welcome_greeting() -> void:
	_show_kasir_bubble("Selamat datang di Betamart! Promo benih Cabai & Jagung di kasir ya!", 3.6)


func try_interact_at_world_pos(world_pos: Vector2) -> bool:
	if not _player_near_kasir:
		return false
	var kasir_rect := Rect2(Vector2(676.0, 12.0), Vector2(264.0, 184.0))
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
	var scene := get_tree().current_scene
	if scene:
		var shop_ui := scene.get_node_or_null("ShopUI")
		if shop_ui and shop_ui.has_method("open_shop"):
			_show_kasir_bubble("Mau beli benih promo atau jual hasil kebun, Kak?", 2.4)
			shop_ui.call("open_shop", "betamart", "buy")
			return

	var msg := KASIR_GREETINGS[_greeting_idx % KASIR_GREETINGS.size()]
	_greeting_idx += 1
	_show_kasir_bubble(msg, 3.6)

	if scene:
		var sfx := scene.get_node_or_null("SfxManager") as SfxManager
		if sfx:
			sfx.play("npc_greet", -4.0, 0.08)


func _build_kasir_ui() -> void:
	var kasir_node := get_node_or_null("InteriorYSort/KasirNPC") as Node2D
	if not kasir_node:
		return

	# Hint badge kecil rapi di atas kepala kasir (otomatis tersembunyi saat bubble chat aktif!)
	_kasir_hint_holder = Node2D.new()
	_kasir_hint_holder.position = Vector2(0.0, -110.0)
	_kasir_hint_holder.z_index = 110
	_kasir_hint_holder.z_as_relative = false
	_kasir_hint_holder.visible = false
	kasir_node.add_child(_kasir_hint_holder)

	_kasir_hint_panel = PanelContainer.new()
	_kasir_hint_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.76, 0.14, 0.17, 0.94)
	sb.border_color = Color(0.99, 0.85, 0.28, 1.0)
	sb.border_width_left = 2
	sb.border_width_top = 2
	sb.border_width_right = 2
	sb.border_width_bottom = 3
	sb.anti_aliasing = false
	sb.content_margin_left = 10
	sb.content_margin_right = 10
	sb.content_margin_top = 4
	sb.content_margin_bottom = 4
	_kasir_hint_panel.add_theme_stylebox_override("panel", sb)
	_kasir_hint_holder.add_child(_kasir_hint_panel)

	var hint_lbl := Label.new()
	hint_lbl.text = "Buka Toko (Klik)"
	hint_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hint_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hint_lbl.add_theme_font_size_override("font_size", 12)
	hint_lbl.add_theme_color_override("font_color", Color(1.0, 0.96, 0.68))
	hint_lbl.add_theme_color_override("font_outline_color", Color(0.14, 0.04, 0.06))
	hint_lbl.add_theme_constant_override("outline_size", 3)
	_kasir_hint_panel.add_child(hint_lbl)

	var min_sz := _kasir_hint_panel.get_combined_minimum_size()
	_kasir_hint_panel.size = min_sz
	_kasir_hint_panel.position = Vector2(-min_sz.x * 0.5, -min_sz.y)

	# Bubble Chat Pixel-Art Kasir (geser sedikit ke kiri agar tidak terpotong dinding kanan!)
	_chat_bubble = NPC_BUBBLE_SCRIPT.new() as Node2D
	_chat_bubble.name = "KasirChatBubble"
	kasir_node.add_child(_chat_bubble)
	if _chat_bubble.has_method("set_anchor_offset"):
		_chat_bubble.call("set_anchor_offset", Vector2(0.0, -104.0))
	if _chat_bubble.has_method("configure_style"):
		_chat_bubble.call("configure_style", Color(0.82, 0.14, 0.16, 1.0), Color(0.76, 0.12, 0.16, 1.0), Color(0.16, 0.10, 0.14, 1.0), 212.0, -56.0)
	if _chat_bubble.has_signal("bubble_hidden"):
		_chat_bubble.connect("bubble_hidden", _on_bubble_hidden)


func _show_kasir_bubble(msg: String, duration: float = 3.2) -> void:
	if _kasir_hint_holder:
		_kasir_hint_holder.visible = false
	if _chat_bubble and _chat_bubble.has_method("show_message"):
		_chat_bubble.call("show_message", "Kasir Betamart", msg, duration)


func _on_bubble_hidden() -> void:
	if _player_near_kasir and _kasir_hint_holder:
		_kasir_hint_holder.visible = true


func _on_kasir_zone_entered(body: Node2D) -> void:
	if body is CharacterBody2D and (body.is_in_group("player") or body.has_method("lakukan_aksi_petak")):
		_player_near_kasir = true
		var speaking := _chat_bubble != null and _chat_bubble.has_method("is_bubble_visible") and bool(_chat_bubble.call("is_bubble_visible"))
		if _kasir_hint_holder and not speaking:
			_kasir_hint_holder.visible = true


func _on_kasir_zone_exited(body: Node2D) -> void:
	if body is CharacterBody2D and (body.is_in_group("player") or body.has_method("lakukan_aksi_petak")):
		_player_near_kasir = false
		if _kasir_hint_holder:
			_kasir_hint_holder.visible = false
