extends Node2D
class_name NpcChatBubble

## Gelembung Obrolan (Bubble Chat) Pixel-Art 16-bit untuk semua NPC di Kampungku:
## - Menggambar badan bubble membulat pixel (stepped corners), bayangan hangat, highlight atas,
##   dan ekor panah (tail) yang menunjuk langsung ke kepala NPC.
## - Selalu unshaded & z_index absolut tinggi (120) agar tidak pernah tertutup atap, pohon,
##   lampu malam, atau hujan, namun tetap berada di bawah HUD (CanvasLayer).
## - Mendukung auto-wrap teks rapi, label nama pembicara, dan pergeseran horizontal (bubble_shift_x)
##   agar tetap di dalam ruangan saat NPC dekat dinding sambil ekornya tetap menunjuk ke NPC!

const TAIL_HEIGHT: float = 10.0
const PAD_X: float = 12.0
const PAD_TOP: float = 8.0
const PAD_BOTTOM: float = 9.0
const CORNER_STEP: float = 4.0

var border_color: Color = Color(0.36, 0.22, 0.12, 1.0)
var fill_color: Color = Color(0.99, 0.97, 0.90, 0.98)
var shadow_color: Color = Color(0.10, 0.06, 0.04, 0.34)
var speaker_color: Color = Color(0.58, 0.28, 0.08, 1.0)
var text_color: Color = Color(0.18, 0.11, 0.07, 1.0)
var max_text_width: float = 216.0
var bubble_shift_x: float = 0.0

var _content_box: VBoxContainer = null
var _speaker_lbl: Label = null
var _message_lbl: Label = null
var _bubble_rect: Rect2 = Rect2()
var _is_showing: bool = false
var _hide_timer: float = 0.0
var _base_y: float = 0.0
var _bob_phase: float = 0.0
var _anim_tween: Tween = null

signal bubble_hidden()


func _ready() -> void:
	z_index = 120
	z_as_relative = false
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	visible = false
	_base_y = position.y

	var unshaded := CanvasItemMaterial.new()
	unshaded.light_mode = CanvasItemMaterial.LIGHT_MODE_UNSHADED
	material = unshaded

	_content_box = VBoxContainer.new()
	_content_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_content_box.material = unshaded
	_content_box.add_theme_constant_override("separation", 2)
	add_child(_content_box)

	_speaker_lbl = Label.new()
	_speaker_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_speaker_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_speaker_lbl.material = unshaded
	_speaker_lbl.add_theme_font_size_override("font_size", 11)
	_speaker_lbl.add_theme_color_override("font_color", speaker_color)
	_speaker_lbl.visible = false
	_content_box.add_child(_speaker_lbl)

	_message_lbl = Label.new()
	_message_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_message_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_message_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_message_lbl.material = unshaded
	_message_lbl.add_theme_font_size_override("font_size", 12)
	_message_lbl.add_theme_constant_override("line_spacing", 2)
	_message_lbl.add_theme_color_override("font_color", text_color)
	_content_box.add_child(_message_lbl)


func configure_style(
	p_border: Color,
	p_speaker: Color,
	p_text: Color = Color(0.18, 0.11, 0.07, 1.0),
	p_max_width: float = 216.0,
	p_shift_x: float = 0.0
) -> void:
	border_color = p_border
	speaker_color = p_speaker
	text_color = p_text
	max_text_width = maxf(120.0, p_max_width)
	bubble_shift_x = p_shift_x
	if _speaker_lbl:
		_speaker_lbl.add_theme_color_override("font_color", speaker_color)
	if _message_lbl:
		_message_lbl.add_theme_color_override("font_color", text_color)


func set_anchor_offset(offset: Vector2) -> void:
	position = offset
	_base_y = offset.y


func is_bubble_visible() -> bool:
	return _is_showing and visible


func show_message(speaker_name: String, message: String, duration: float = 3.6) -> void:
	if not _content_box or not _speaker_lbl or not _message_lbl:
		return

	if _speaker_lbl:
		var has_speaker := not speaker_name.strip_edges().is_empty()
		_speaker_lbl.visible = has_speaker
		_speaker_lbl.text = speaker_name
		_speaker_lbl.add_theme_color_override("font_color", speaker_color)

	_message_lbl.text = message
	_message_lbl.add_theme_color_override("font_color", text_color)

	_layout_bubble(speaker_name, message)

	_is_showing = true
	_hide_timer = duration
	_bob_phase = 0.0
	visible = true
	modulate.a = 0.0
	scale = Vector2(0.76, 0.76)
	position.y = _base_y

	if _anim_tween and _anim_tween.is_valid():
		_anim_tween.kill()
	_anim_tween = create_tween()
	_anim_tween.tween_property(self, "modulate:a", 1.0, 0.14).set_ease(Tween.EASE_OUT)
	_anim_tween.parallel().tween_property(self, "scale", Vector2.ONE, 0.18).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	queue_redraw()


func hide_immediately() -> void:
	if _anim_tween and _anim_tween.is_valid():
		_anim_tween.kill()
	_is_showing = false
	_hide_timer = 0.0
	visible = false
	modulate.a = 0.0
	scale = Vector2.ONE
	bubble_hidden.emit()


func _layout_bubble(speaker_name: String, message: String) -> void:
	var font: Font = _message_lbl.get_theme_font("font")
	var msg_size: int = _message_lbl.get_theme_font_size("font_size")
	var spk_size: int = _speaker_lbl.get_theme_font_size("font_size")

	# Ukur lebar teks terpanjang (menghormati baris baru eksplisit)
	var longest_px := 72.0
	if font:
		if not speaker_name.is_empty():
			var spk_w := font.get_string_size(speaker_name, HORIZONTAL_ALIGNMENT_LEFT, -1, spk_size).x
			longest_px = maxf(longest_px, spk_w)
		for line in message.split("\n"):
			var lw := font.get_string_size(line, HORIZONTAL_ALIGNMENT_LEFT, -1, msg_size).x
			longest_px = maxf(longest_px, lw)
	else:
		longest_px = maxf(longest_px, float(message.length()) * 7.5)

	var content_w := clampf(ceilf(longest_px) + 6.0, 84.0, max_text_width)

	# Hitung tinggi aktual setelah wrap teks (termasuk line_spacing 2px antar baris)
	# Catatan: Jangan pakai _content_box.get_combined_minimum_size().y sebelum layout pass,
	# karena Label dengan autowrap saat lebar awalnya 0px akan menghitung 1 huruf per baris!
	var msg_h := 16.0
	if font:
		var line_h := maxf(12.0, font.get_height(msg_size))
		var break_flags: int = TextServer.BREAK_MANDATORY | TextServer.BREAK_WORD_BOUND | TextServer.BREAK_GRAPHEME_BOUND | TextServer.BREAK_ADAPTIVE
		var multi_sz := font.get_multiline_string_size(message, HORIZONTAL_ALIGNMENT_CENTER, content_w, msg_size, -1, break_flags)
		var est_lines := maxi(1, int(ceilf(multi_sz.y / line_h)))
		msg_h = maxf(16.0, ceilf(multi_sz.y) + float(est_lines - 1) * 2.5 + 4.0)
	else:
		msg_h = 34.0

	var spk_h := 0.0
	if _speaker_lbl.visible:
		spk_h = 16.0 if not font else maxf(14.0, ceilf(font.get_height(spk_size)) + 3.0)

	var content_h := msg_h + (spk_h + 2.0 if _speaker_lbl.visible else 0.0)

	_speaker_lbl.custom_minimum_size = Vector2(content_w, spk_h)
	_speaker_lbl.size = Vector2(content_w, spk_h)
	_message_lbl.custom_minimum_size = Vector2(content_w, msg_h)
	_message_lbl.size = Vector2(content_w, msg_h)
	_content_box.custom_minimum_size = Vector2(content_w, content_h)
	_content_box.size = Vector2(content_w, content_h)

	var box_w := ceilf((content_w + PAD_X * 2.0) * 0.5) * 2.0
	var box_h := ceilf((content_h + PAD_TOP + PAD_BOTTOM) * 0.5) * 2.0

	# Pastikan ekor tetap berada di dalam rentang horizontal badan bubble
	var max_shift := maxf(0.0, box_w * 0.5 - 22.0)
	var applied_shift := clampf(bubble_shift_x, -max_shift, max_shift)

	var left_x := roundf(-box_w * 0.5 + applied_shift)
	var top_y := roundf(-(TAIL_HEIGHT + box_h))
	_bubble_rect = Rect2(Vector2(left_x, top_y), Vector2(box_w, box_h))

	_content_box.position = Vector2(left_x + PAD_X, top_y + PAD_TOP)


func _process(delta: float) -> void:
	if not _is_showing:
		return

	_bob_phase += delta
	position.y = _base_y + sin(_bob_phase * 4.2) * 2.2

	if _hide_timer > 0.0:
		_hide_timer -= delta
		if _hide_timer <= 0.0:
			_is_showing = false
			if _anim_tween and _anim_tween.is_valid():
				_anim_tween.kill()
			_anim_tween = create_tween()
			_anim_tween.tween_property(self, "modulate:a", 0.0, 0.22).set_ease(Tween.EASE_IN)
			_anim_tween.parallel().tween_property(self, "scale", Vector2(0.88, 0.88), 0.22)
			_anim_tween.tween_callback(func():
				if not _is_showing:
					visible = false
					scale = Vector2.ONE
					bubble_hidden.emit()
			)


func _draw() -> void:
	if _bubble_rect.size.x <= 4.0 or _bubble_rect.size.y <= 4.0:
		return

	var r := _bubble_rect
	var x0 := r.position.x
	var y0 := r.position.y
	var w := r.size.x
	var h := r.size.y
	var bottom_y := y0 + h

	# Ekor menunjuk tepat ke (0, 0) di atas kepala NPC!
	var tail_tip_x := 0.0
	var tail_half_w := 7.0

	# 1. Bayangan lembut (offset 3px kanan-bawah)
	_draw_pixel_rounded_box(Rect2(Vector2(x0 + 3.0, y0 + 3.0), Vector2(w, h)), shadow_color)
	var shadow_tail := PackedVector2Array([
		Vector2(tail_tip_x - tail_half_w + 3.0, bottom_y + 1.0),
		Vector2(tail_tip_x + tail_half_w + 3.0, bottom_y + 1.0),
		Vector2(tail_tip_x + 3.0, 3.0),
	])
	draw_colored_polygon(shadow_tail, shadow_color)

	# 2. Lapisan outline gelap 2px (badan gelembung + ekor)
	_draw_pixel_rounded_box(Rect2(Vector2(x0 - 2.0, y0 - 2.0), Vector2(w + 4.0, h + 4.0)), border_color)
	var border_tail := PackedVector2Array([
		Vector2(tail_tip_x - tail_half_w - 2.0, bottom_y),
		Vector2(tail_tip_x + tail_half_w + 2.0, bottom_y),
		Vector2(tail_tip_x, 2.0),
	])
	draw_colored_polygon(border_tail, border_color)

	# 3. Isi utama gelembung kertas krem hangat
	_draw_pixel_rounded_box(r, fill_color)

	# Highlight tipis di tepi atas & bayangan hangat tipis di tepi bawah dalam bubble
	draw_rect(Rect2(Vector2(x0 + 4.0, y0 + 1.0), Vector2(w - 8.0, 2.0)), Color(1.0, 1.0, 0.98, 0.85))
	draw_rect(Rect2(Vector2(x0 + 4.0, bottom_y - 3.0), Vector2(w - 8.0, 3.0)), Color(0.92, 0.86, 0.72, 0.85))

	# 4. Isi ekor menyatu mulus dengan badan bubble (menutup garis border tepat di pangkal ekor!)
	var fill_tail := PackedVector2Array([
		Vector2(tail_tip_x - tail_half_w, bottom_y - 2.0),
		Vector2(tail_tip_x + tail_half_w, bottom_y - 2.0),
		Vector2(tail_tip_x, -1.0),
	])
	draw_colored_polygon(fill_tail, fill_color)


func _draw_pixel_rounded_box(rect: Rect2, col: Color) -> void:
	# Kotak membulat pixel bertingkat (stepped pixel corners) agar tajam tanpa blur anti-aliasing
	var x := rect.position.x
	var y := rect.position.y
	var w := rect.size.x
	var h := rect.size.y
	var c := CORNER_STEP
	draw_rect(Rect2(Vector2(x + c, y), Vector2(maxf(2.0, w - c * 2.0), h)), col)
	draw_rect(Rect2(Vector2(x, y + c), Vector2(w, maxf(2.0, h - c * 2.0))), col)
	draw_rect(Rect2(Vector2(x + 2.0, y + 2.0), Vector2(maxf(2.0, w - 4.0), maxf(2.0, h - 4.0))), col)
