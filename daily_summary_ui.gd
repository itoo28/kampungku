extends CanvasLayer
class_name DailySummaryUI

## Layar Rekap Harian saat petani tidur di kasur Rumahku:
## - Menampilkan hasil panen, rincian penjualan, pendapatan, pengeluaran, laba bersih, & saldo.
## - Menampilkan hari & cuaca esok hari serta konfirmasi Auto-Save.

const TEX_PANEL_WOOD: Texture2D = preload("res://sprites/ui/panel_tas.png")
const PATH_ICON_KOIN: String = "res://sprites/ui/icon_koin.png"

@export var sfx_node: NodePath = ^"../SfxManager"
@export var time_weather_node: NodePath = ^"../TimeWeatherManager"

var sfx: Node = null
var time_weather: Node = null

var is_open: bool = false
var _can_dismiss_at_ms: int = 0

var _backdrop: ColorRect = null
var _modal_panel: NinePatchRect = null
var _header_sub_label: Label = null
var _harvest_label: Label = null
var _sales_vbox: VBoxContainer = null
var _earn_val_label: Label = null
var _spent_val_label: Label = null
var _net_val_label: Label = null
var _balance_val_label: Label = null
var _tomorrow_label: Label = null
var _save_status_label: Label = null
var _btn_wake: Button = null

signal summary_closed()


func _ready() -> void:
	layer = 60
	visible = false

	sfx = get_node_or_null(sfx_node)
	time_weather = get_node_or_null(time_weather_node)
	var parent := get_parent()
	if parent:
		if not sfx:
			sfx = parent.get_node_or_null("SfxManager")
		if not time_weather:
			time_weather = parent.get_node_or_null("TimeWeatherManager")

	_build_ui()


func _unhandled_input(event: InputEvent) -> void:
	if not is_open:
		return
	if Time.get_ticks_msec() < _can_dismiss_at_ms:
		return
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == KEY_SPACE or event.keycode == KEY_ENTER or event.keycode == KEY_KP_ENTER or event.keycode == KEY_ESCAPE:
			_on_wake_pressed()
			get_viewport().set_input_as_handled()


func _build_ui() -> void:
	_backdrop = ColorRect.new()
	_backdrop.name = "SummaryBackdrop"
	_backdrop.set_anchors_preset(Control.PRESET_FULL_RECT)
	_backdrop.color = Color(0.04, 0.04, 0.08, 0.78)
	_backdrop.visible = false
	_backdrop.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_backdrop)

	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_backdrop.add_child(center)

	_modal_panel = NinePatchRect.new()
	_modal_panel.name = "SummaryPanel"
	_modal_panel.texture = TEX_PANEL_WOOD
	_modal_panel.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_modal_panel.patch_margin_left = 20
	_modal_panel.patch_margin_top = 20
	_modal_panel.patch_margin_right = 20
	_modal_panel.patch_margin_bottom = 20
	_modal_panel.custom_minimum_size = Vector2(568.0, 506.0)
	_modal_panel.clip_contents = true
	_modal_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	center.add_child(_modal_panel)

	var root_vbox := VBoxContainer.new()
	root_vbox.set_anchors_preset(Control.PRESET_FULL_RECT)
	root_vbox.offset_left = 22.0
	root_vbox.offset_right = -22.0
	root_vbox.offset_top = 18.0
	root_vbox.offset_bottom = -18.0
	root_vbox.add_theme_constant_override("separation", 8)
	_modal_panel.add_child(root_vbox)

	# --- HEADER ---
	var header_panel := PanelContainer.new()
	header_panel.add_theme_stylebox_override("panel", _make_box(Color(0.36, 0.21, 0.10, 0.96), Color(0.98, 0.82, 0.36, 1.0), 10, 6))
	root_vbox.add_child(header_panel)

	var header_col := VBoxContainer.new()
	header_col.add_theme_constant_override("separation", 2)
	header_panel.add_child(header_col)

	var title := Label.new()
	title.text = "REKAP HARIAN KAMPUNGKU"
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.add_theme_font_size_override("font_size", 16)
	title.add_theme_color_override("font_color", Color(1.0, 0.95, 0.72))
	title.add_theme_color_override("font_outline_color", Color(0.12, 0.06, 0.04))
	title.add_theme_constant_override("outline_size", 3)
	header_col.add_child(title)

	_header_sub_label = Label.new()
	_header_sub_label.text = "Senin · Hari 1 Selesai"
	_header_sub_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_header_sub_label.add_theme_font_size_override("font_size", 12)
	_header_sub_label.add_theme_color_override("font_color", Color(0.98, 0.92, 0.80))
	header_col.add_child(_header_sub_label)

	# --- HASIL PANEN HARI INI ---
	var harvest_box := PanelContainer.new()
	harvest_box.add_theme_stylebox_override("panel", _make_box(Color(0.97, 0.93, 0.82, 0.95), Color(0.62, 0.44, 0.24, 1.0), 10, 6))
	root_vbox.add_child(harvest_box)

	var harvest_col := VBoxContainer.new()
	harvest_col.add_theme_constant_override("separation", 2)
	harvest_box.add_child(harvest_col)

	var h_title := Label.new()
	h_title.text = "HASIL PANEN HARI INI"
	h_title.add_theme_font_size_override("font_size", 11)
	h_title.add_theme_color_override("font_color", Color(0.45, 0.26, 0.10))
	harvest_col.add_child(h_title)

	_harvest_label = Label.new()
	_harvest_label.text = "Belum ada tanaman yang dipanen hari ini."
	_harvest_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_harvest_label.add_theme_font_size_override("font_size", 12)
	_harvest_label.add_theme_color_override("font_color", Color(0.22, 0.13, 0.06))
	harvest_col.add_child(_harvest_label)

	# --- RINCIAN PENJUALAN ---
	var sales_box := PanelContainer.new()
	sales_box.size_flags_vertical = Control.SIZE_EXPAND_FILL
	sales_box.custom_minimum_size = Vector2(0.0, 96.0)
	sales_box.add_theme_stylebox_override("panel", _make_box(Color(0.97, 0.93, 0.82, 0.95), Color(0.62, 0.44, 0.24, 1.0), 10, 6))
	root_vbox.add_child(sales_box)

	var sales_outer := VBoxContainer.new()
	sales_outer.add_theme_constant_override("separation", 4)
	sales_box.add_child(sales_outer)

	var s_title := Label.new()
	s_title.text = "PENJUALAN HASIL TANI"
	s_title.add_theme_font_size_override("font_size", 11)
	s_title.add_theme_color_override("font_color", Color(0.45, 0.26, 0.10))
	sales_outer.add_child(s_title)

	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sales_outer.add_child(scroll)

	_sales_vbox = VBoxContainer.new()
	_sales_vbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_sales_vbox.add_theme_constant_override("separation", 3)
	scroll.add_child(_sales_vbox)

	# --- RINGKASAN KEUANGAN ---
	var finance_box := PanelContainer.new()
	finance_box.add_theme_stylebox_override("panel", _make_box(Color(0.98, 0.95, 0.86, 0.98), Color(0.76, 0.56, 0.26, 1.0), 12, 8))
	root_vbox.add_child(finance_box)

	var fin_col := VBoxContainer.new()
	fin_col.add_theme_constant_override("separation", 4)
	finance_box.add_child(fin_col)

	_earn_val_label = _add_stat_row(fin_col, "Pendapatan Penjualan", "Rp 0", Color(0.12, 0.48, 0.16))
	_spent_val_label = _add_stat_row(fin_col, "Pengeluaran Belanja", "Rp 0", Color(0.68, 0.18, 0.14))
	_net_val_label = _add_stat_row(fin_col, "Laba Bersih Hari Ini", "Rp 0", Color(0.24, 0.14, 0.06))

	var sep := ColorRect.new()
	sep.custom_minimum_size = Vector2(0.0, 2.0)
	sep.color = Color(0.74, 0.58, 0.36, 0.7)
	fin_col.add_child(sep)

	var bal_row := HBoxContainer.new()
	bal_row.add_theme_constant_override("separation", 6)
	fin_col.add_child(bal_row)

	var bal_title := Label.new()
	bal_title.text = "Saldo Dompet Sekarang"
	bal_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	bal_title.add_theme_font_size_override("font_size", 13)
	bal_title.add_theme_color_override("font_color", Color(0.26, 0.13, 0.05))
	bal_row.add_child(bal_title)

	var coin_icon := TextureRect.new()
	coin_icon.texture = _load_texture_safe(PATH_ICON_KOIN)
	coin_icon.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	coin_icon.custom_minimum_size = Vector2(20.0, 20.0)
	coin_icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	coin_icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	bal_row.add_child(coin_icon)

	_balance_val_label = Label.new()
	_balance_val_label.text = "Rp 15.000"
	_balance_val_label.add_theme_font_size_override("font_size", 14)
	_balance_val_label.add_theme_color_override("font_color", Color(0.62, 0.34, 0.04))
	bal_row.add_child(_balance_val_label)

	# --- INFO HARI BARU & AUTO-SAVE ---
	_tomorrow_label = Label.new()
	_tomorrow_label.text = "Hari Baru: Selasa (Hari 2) · Cuaca: Cerah"
	_tomorrow_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_tomorrow_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_tomorrow_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_tomorrow_label.add_theme_font_size_override("font_size", 12)
	_tomorrow_label.add_theme_color_override("font_color", Color(0.22, 0.14, 0.08))
	root_vbox.add_child(_tomorrow_label)

	_save_status_label = Label.new()
	_save_status_label.text = "Progres permainan tersimpan otomatis."
	_save_status_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_save_status_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_save_status_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_save_status_label.add_theme_font_size_override("font_size", 12)
	_save_status_label.add_theme_color_override("font_color", Color(0.12, 0.46, 0.18))
	root_vbox.add_child(_save_status_label)

	# --- TOMBOL BANGUN PAGI ---
	_btn_wake = Button.new()
	_btn_wake.text = "BANGUN PAGI"
	_btn_wake.custom_minimum_size = Vector2(0.0, 42.0)
	_btn_wake.focus_mode = Control.FOCUS_NONE
	_btn_wake.add_theme_font_size_override("font_size", 14)
	_btn_wake.pressed.connect(_on_wake_pressed)
	root_vbox.add_child(_btn_wake)


func _add_stat_row(parent: VBoxContainer, label_text: String, val_text: String, val_color: Color) -> Label:
	var row := HBoxContainer.new()
	parent.add_child(row)

	var left := Label.new()
	left.text = label_text
	left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	left.add_theme_font_size_override("font_size", 12)
	left.add_theme_color_override("font_color", Color(0.32, 0.18, 0.09))
	row.add_child(left)

	var right := Label.new()
	right.text = val_text
	right.add_theme_font_size_override("font_size", 12)
	right.add_theme_color_override("font_color", val_color)
	row.add_child(right)
	return right


func show_summary(
	summary_data: Dictionary,
	next_day_num: int,
	next_day_name: String,
	next_weather_name: String,
	auto_saved: bool
) -> void:
	is_open = true
	visible = true
	if _backdrop:
		_backdrop.visible = true
		_backdrop.mouse_filter = Control.MOUSE_FILTER_STOP
	_can_dismiss_at_ms = Time.get_ticks_msec() + 350

	if time_weather and time_weather.has_method("push_pause"):
		time_weather.call("push_pause", "daily_summary")

	if sfx and sfx.has_method("play"):
		sfx.call("play", "morning_chime", -2.0, 0.03)

	var old_day_num := int(summary_data.get("day_number", 1))
	var old_day_name := String(summary_data.get("day_name", "Senin"))
	if _header_sub_label:
		_header_sub_label.text = "%s · Hari %d Selesai" % [old_day_name, old_day_num]

	# Hasil Panen
	var harvested: Dictionary = summary_data.get("harvested_items", {})
	if _harvest_label:
		if harvested.is_empty():
			_harvest_label.text = "Belum ada tanaman yang dipanen hari ini."
		else:
			var parts: Array[String] = []
			for k in harvested.keys():
				var entry: Dictionary = harvested[k]
				parts.append("%s x%d" % [String(entry.get("name", k)), int(entry.get("qty", 0))])
			_harvest_label.text = "  ·  ".join(parts)

	# Rincian Penjualan
	if _sales_vbox:
		for child in _sales_vbox.get_children():
			child.queue_free()
		var sold: Dictionary = summary_data.get("sold_items", {})
		if sold.is_empty():
			var empty_lbl := Label.new()
			empty_lbl.text = "Belum ada penjualan hari ini. Jual panen di Indo Market / Betamart!"
			empty_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			empty_lbl.add_theme_font_size_override("font_size", 12)
			empty_lbl.add_theme_color_override("font_color", Color(0.42, 0.28, 0.16))
			_sales_vbox.add_child(empty_lbl)
		else:
			for k in sold.keys():
				var entry: Dictionary = sold[k]
				var row := HBoxContainer.new()
				_sales_vbox.add_child(row)

				var left := Label.new()
				left.text = "%s  x%d" % [String(entry.get("name", k)), int(entry.get("qty", 0))]
				left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
				left.add_theme_font_size_override("font_size", 12)
				left.add_theme_color_override("font_color", Color(0.22, 0.13, 0.06))
				row.add_child(left)

				var right := Label.new()
				right.text = _format_rupiah(int(entry.get("revenue", 0)), true)
				right.add_theme_font_size_override("font_size", 12)
				right.add_theme_color_override("font_color", Color(0.12, 0.48, 0.16))
				row.add_child(right)

	# Keuangan
	var earnings := int(summary_data.get("earnings", 0))
	var spent := int(summary_data.get("spent", 0))
	var net := int(summary_data.get("net_profit", earnings - spent))
	var balance := int(summary_data.get("balance", 0))

	if _earn_val_label:
		_earn_val_label.text = _format_rupiah(earnings, earnings > 0)
	if _spent_val_label:
		_spent_val_label.text = _format_rupiah(-spent, false) if spent > 0 else "Rp 0"
	if _net_val_label:
		_net_val_label.text = _format_rupiah(net, net > 0)
		var net_col := Color(0.12, 0.48, 0.16) if net > 0 else (Color(0.68, 0.18, 0.14) if net < 0 else Color(0.26, 0.16, 0.08))
		_net_val_label.add_theme_color_override("font_color", net_col)
	if _balance_val_label:
		_balance_val_label.text = _format_rupiah(balance, false)

	if _tomorrow_label:
		_tomorrow_label.text = "Hari Baru: %s (Hari %d)  ·  Cuaca: %s" % [next_day_name, next_day_num, next_weather_name]

	if _save_status_label:
		if auto_saved:
			_save_status_label.text = "Progres permainan tersimpan otomatis!"
			_save_status_label.add_theme_color_override("font_color", Color(0.12, 0.48, 0.18))
		else:
			_save_status_label.text = "Catatan: Penyimpanan otomatis belum aktif."
			_save_status_label.add_theme_color_override("font_color", Color(0.64, 0.28, 0.10))

	if _modal_panel:
		var vp := get_viewport().get_visible_rect().size
		var target_w := minf(568.0, maxf(320.0, vp.x - 24.0))
		var target_h := minf(506.0, maxf(320.0, vp.y - 24.0))
		_modal_panel.custom_minimum_size = Vector2(target_w, target_h)
		_modal_panel.pivot_offset = _modal_panel.custom_minimum_size * 0.5
		_modal_panel.scale = Vector2(0.90, 0.90)
		_modal_panel.modulate.a = 0.0
		var tw := create_tween()
		tw.tween_property(_modal_panel, "scale", Vector2.ONE, 0.20).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		tw.parallel().tween_property(_modal_panel, "modulate:a", 1.0, 0.18)


func _on_wake_pressed() -> void:
	if not is_open:
		return
	is_open = false
	visible = false
	if _backdrop:
		_backdrop.visible = false
		_backdrop.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if time_weather and time_weather.has_method("pop_pause"):
		time_weather.call("pop_pause", "daily_summary")
	if sfx and sfx.has_method("play"):
		sfx.call("play", "ui_click", -2.5, 0.04)
	summary_closed.emit()


func is_point_over_ui(_screen_pos: Vector2) -> bool:
	return is_open


func _load_texture_safe(res_path: String) -> Texture2D:
	if ResourceLoader.exists(res_path):
		var loaded := load(res_path) as Texture2D
		if loaded:
			return loaded
	var abs_path := ProjectSettings.globalize_path(res_path)
	if FileAccess.file_exists(abs_path):
		var img := Image.load_from_file(abs_path)
		if img and not img.is_empty():
			return ImageTexture.create_from_image(img)
	return null


func _format_rupiah(amount: int, show_plus: bool = false) -> String:
	var negative := amount < 0
	var raw := str(absi(amount))
	var parts: Array[String] = []
	var idx := raw.length()
	while idx > 0:
		var start := maxi(0, idx - 3)
		parts.push_front(raw.substr(start, idx - start))
		idx = start
	var formatted := ".".join(parts)
	if negative:
		return "-Rp %s" % formatted
	if show_plus and amount > 0:
		return "+Rp %s" % formatted
	return "Rp %s" % formatted


func _make_box(bg: Color, border: Color, pad_x: int, pad_y: int) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.border_width_left = 2
	sb.border_width_top = 2
	sb.border_width_right = 2
	sb.border_width_bottom = 3
	sb.anti_aliasing = false
	sb.content_margin_left = float(pad_x)
	sb.content_margin_right = float(pad_x)
	sb.content_margin_top = float(pad_y)
	sb.content_margin_bottom = float(pad_y)
	return sb
