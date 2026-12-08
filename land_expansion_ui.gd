extends CanvasLayer
class_name LandExpansionUI

## Panel Kelola & Perluas Lahan bergaya pixel kayu hangat (Mobile & Desktop):
## - Tab PERLUAS LADANG: Upgrade bertahap Ladang Utama (Lv.1 -> Lv.4, 24 -> 40 petak).
## - Tab BELI KAPLING: Beli 3 kapling lahan baru di area lain desa (+21, +35, +32 petak).

const TEX_PANEL_WOOD: Texture2D = preload("res://sprites/ui/panel_tas.png")
const PATH_ICON_KOIN: String = "res://sprites/ui/icon_koin.png"

@export var ladang_node: NodePath = ^"../Ladang"
@export var economy_node: NodePath = ^"../EconomyManager"
@export var sfx_node: NodePath = ^"../SfxManager"
@export var time_weather_node: NodePath = ^"../TimeWeatherManager"
@export var loadout_ui_node: NodePath = ^"../LoadoutUI"

var ladang: Ladang = null
var economy: Node = null
var sfx: Node = null
var time_weather: Node = null
var loadout_ui: Node = null

var is_open: bool = false
var current_tab: String = "upgrade"
var _focus_plot_id: String = ""

var _backdrop: ColorRect = null
var _modal_panel: NinePatchRect = null
var _balance_label: Label = null
var _summary_label: Label = null
var _btn_tab_upgrade: Button = null
var _btn_tab_plots: Button = null
var _list_vbox: VBoxContainer = null
var _status_label: Label = null

signal panel_opened()
signal panel_closed()


func _ready() -> void:
	layer = 23
	visible = false

	ladang = get_node_or_null(ladang_node) as Ladang
	economy = get_node_or_null(economy_node)
	sfx = get_node_or_null(sfx_node)
	time_weather = get_node_or_null(time_weather_node)
	loadout_ui = get_node_or_null(loadout_ui_node)

	var parent := get_parent()
	if parent:
		if not ladang:
			ladang = parent.get_node_or_null("Ladang") as Ladang
		if not economy:
			economy = parent.get_node_or_null("EconomyManager")
		if not sfx:
			sfx = parent.get_node_or_null("SfxManager")
		if not time_weather:
			time_weather = parent.get_node_or_null("TimeWeatherManager")
		if not loadout_ui:
			loadout_ui = parent.get_node_or_null("LoadoutUI")

	_build_ui()

	if economy and economy.has_signal("money_changed"):
		economy.connect("money_changed", _on_money_changed)
	if ladang and ladang.has_signal("land_expanded"):
		ladang.land_expanded.connect(_on_land_expanded)


func _unhandled_input(event: InputEvent) -> void:
	if not is_open:
		return
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == KEY_ESCAPE:
			close_panel()
			get_viewport().set_input_as_handled()


func _build_ui() -> void:
	_backdrop = ColorRect.new()
	_backdrop.name = "LandBackdrop"
	_backdrop.set_anchors_preset(Control.PRESET_FULL_RECT)
	_backdrop.color = Color(0.05, 0.04, 0.08, 0.62)
	_backdrop.visible = false
	_backdrop.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_backdrop.gui_input.connect(_on_backdrop_gui_input)
	add_child(_backdrop)

	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_backdrop.add_child(center)

	_modal_panel = NinePatchRect.new()
	_modal_panel.name = "LandModalPanel"
	_modal_panel.texture = TEX_PANEL_WOOD
	_modal_panel.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_modal_panel.patch_margin_left = 20
	_modal_panel.patch_margin_top = 20
	_modal_panel.patch_margin_right = 20
	_modal_panel.patch_margin_bottom = 20
	_modal_panel.custom_minimum_size = Vector2(680.0, 456.0)
	_modal_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	center.add_child(_modal_panel)

	var root_vbox := VBoxContainer.new()
	root_vbox.set_anchors_preset(Control.PRESET_FULL_RECT)
	root_vbox.offset_left = 20.0
	root_vbox.offset_right = -20.0
	root_vbox.offset_top = 18.0
	root_vbox.offset_bottom = -18.0
	root_vbox.add_theme_constant_override("separation", 8)
	_modal_panel.add_child(root_vbox)

	# --- HEADER ---
	var header_bar := PanelContainer.new()
	header_bar.add_theme_stylebox_override("panel", _make_flat_box(Color(0.24, 0.44, 0.18, 1.0), Color(0.98, 0.84, 0.34, 1.0), 10, 6))
	root_vbox.add_child(header_bar)

	var header_hbox := HBoxContainer.new()
	header_hbox.add_theme_constant_override("separation", 10)
	header_bar.add_child(header_hbox)

	var title_lbl := Label.new()
	title_lbl.text = "KELOLA & PERLUAS LAHAN"
	title_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	title_lbl.add_theme_font_size_override("font_size", 16)
	title_lbl.add_theme_color_override("font_color", Color(1.0, 0.98, 0.90))
	title_lbl.add_theme_color_override("font_outline_color", Color(0.10, 0.06, 0.05))
	title_lbl.add_theme_constant_override("outline_size", 2)
	header_hbox.add_child(title_lbl)

	var coin_pill := PanelContainer.new()
	coin_pill.add_theme_stylebox_override("panel", _make_flat_box(Color(0.16, 0.11, 0.07, 0.92), Color(0.98, 0.82, 0.28, 1.0), 8, 3))
	header_hbox.add_child(coin_pill)

	var coin_row := HBoxContainer.new()
	coin_row.add_theme_constant_override("separation", 6)
	coin_pill.add_child(coin_row)

	var coin_icon := TextureRect.new()
	coin_icon.texture = _load_texture_safe(PATH_ICON_KOIN)
	coin_icon.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	coin_icon.custom_minimum_size = Vector2(20, 20)
	coin_icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	coin_icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	coin_row.add_child(coin_icon)

	_balance_label = Label.new()
	_balance_label.text = "Rp 15.000"
	_balance_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_balance_label.add_theme_font_size_override("font_size", 14)
	_balance_label.add_theme_color_override("font_color", Color(1.0, 0.92, 0.48))
	_balance_label.add_theme_color_override("font_outline_color", Color(0.10, 0.06, 0.04))
	_balance_label.add_theme_constant_override("outline_size", 2)
	coin_row.add_child(_balance_label)

	var btn_close := Button.new()
	btn_close.text = "X"
	btn_close.custom_minimum_size = Vector2(36, 32)
	btn_close.focus_mode = Control.FOCUS_NONE
	btn_close.add_theme_font_size_override("font_size", 14)
	btn_close.pressed.connect(close_panel)
	header_hbox.add_child(btn_close)

	# --- SUMMARY BAR ---
	var summary_bar := PanelContainer.new()
	summary_bar.add_theme_stylebox_override("panel", _make_flat_box(Color(0.28, 0.18, 0.10, 0.88), Color(0.86, 0.68, 0.36, 0.9), 10, 4))
	root_vbox.add_child(summary_bar)

	_summary_label = Label.new()
	_summary_label.text = "Total Lahan Dimiliki: 24 Petak"
	_summary_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_summary_label.add_theme_font_size_override("font_size", 13)
	_summary_label.add_theme_color_override("font_color", Color(1.0, 0.95, 0.72))
	summary_bar.add_child(_summary_label)

	# --- TAB ROW ---
	var tab_row := HBoxContainer.new()
	tab_row.add_theme_constant_override("separation", 8)
	root_vbox.add_child(tab_row)

	_btn_tab_upgrade = Button.new()
	_btn_tab_upgrade.text = "PERLUAS LADANG UTAMA"
	_btn_tab_upgrade.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_btn_tab_upgrade.custom_minimum_size = Vector2(0, 36)
	_btn_tab_upgrade.focus_mode = Control.FOCUS_NONE
	_btn_tab_upgrade.add_theme_font_size_override("font_size", 13)
	_btn_tab_upgrade.pressed.connect(func(): _select_tab("upgrade"))
	tab_row.add_child(_btn_tab_upgrade)

	_btn_tab_plots = Button.new()
	_btn_tab_plots.text = "BELI KAPLING BARU"
	_btn_tab_plots.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_btn_tab_plots.custom_minimum_size = Vector2(0, 36)
	_btn_tab_plots.focus_mode = Control.FOCUS_NONE
	_btn_tab_plots.add_theme_font_size_override("font_size", 13)
	_btn_tab_plots.pressed.connect(func(): _select_tab("plots"))
	tab_row.add_child(_btn_tab_plots)

	# --- LIST SCROLL ---
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	root_vbox.add_child(scroll)

	_list_vbox = VBoxContainer.new()
	_list_vbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_list_vbox.add_theme_constant_override("separation", 8)
	scroll.add_child(_list_vbox)

	# --- FOOTER STATUS ---
	_status_label = Label.new()
	_status_label.text = "Perluas ladang utama atau beli kapling baru untuk menanam lebih banyak!"
	_status_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_status_label.add_theme_font_size_override("font_size", 13)
	_status_label.add_theme_color_override("font_color", Color(0.26, 0.15, 0.08))
	root_vbox.add_child(_status_label)


func open_panel(initial_tab: String = "upgrade", focus_plot_id: String = "") -> void:
	current_tab = initial_tab if (initial_tab == "upgrade" or initial_tab == "plots") else "upgrade"
	_focus_plot_id = focus_plot_id

	if loadout_ui and loadout_ui.get("is_storage_open") == true and loadout_ui.has_method("toggle_storage_panel"):
		loadout_ui.call("toggle_storage_panel")

	is_open = true
	visible = true
	if _backdrop:
		_backdrop.visible = true
		_backdrop.mouse_filter = Control.MOUSE_FILTER_STOP

	if time_weather and time_weather.has_method("push_pause"):
		time_weather.call("push_pause", "land_expansion")

	if sfx and sfx.has_method("play"):
		sfx.call("play", "ui_open", -2.5, 0.04)

	_status_label.text = "Perluas ladang utama atau beli kapling baru untuk menanam lebih banyak!"
	_refresh_view()

	if _modal_panel:
		var vp := get_viewport().get_visible_rect().size
		var target_w := minf(680.0, maxf(320.0, vp.x - 28.0))
		var target_h := minf(456.0, maxf(300.0, vp.y - 28.0))
		_modal_panel.custom_minimum_size = Vector2(target_w, target_h)
		_modal_panel.scale = Vector2(0.92, 0.92)
		_modal_panel.modulate.a = 0.0
		_modal_panel.pivot_offset = Vector2(target_w * 0.5, target_h * 0.5)
		var tw := create_tween()
		tw.tween_property(_modal_panel, "scale", Vector2.ONE, 0.16).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		tw.parallel().tween_property(_modal_panel, "modulate:a", 1.0, 0.14)

	panel_opened.emit()


func close_panel() -> void:
	if not is_open:
		return
	is_open = false
	visible = false
	if _backdrop:
		_backdrop.visible = false
		_backdrop.mouse_filter = Control.MOUSE_FILTER_IGNORE

	if time_weather and time_weather.has_method("pop_pause"):
		time_weather.call("pop_pause", "land_expansion")

	if sfx and sfx.has_method("play"):
		sfx.call("play", "ui_click", -4.0, 0.04)

	panel_closed.emit()


func is_point_over_ui(_screen_pos: Vector2) -> bool:
	return is_open


func _select_tab(tab_name: String) -> void:
	if current_tab == tab_name:
		return
	current_tab = tab_name
	if sfx and sfx.has_method("play"):
		sfx.call("play", "ui_click", -3.0, 0.05)
	_refresh_view()


func _refresh_view() -> void:
	if not ladang:
		return

	var money_val: int = int(economy.get("money")) if economy else 0
	if _balance_label:
		_balance_label.text = _format_rupiah(money_val)

	var total_tiles: int = ladang.get_total_farmable_tiles()
	var owned_plots: int = ladang.unlocked_plots.size()
	var max_plots: int = Ladang.EXTRA_PLOT_DEFS.size()
	if _summary_label:
		_summary_label.text = "Ladang Utama Lv.%d  ·  Kapling Tambahan: %d/%d  ·  Total: %d Petak" % [
			ladang.main_farm_level,
			owned_plots,
			max_plots,
			total_tiles,
		]

	if _btn_tab_upgrade and _btn_tab_plots:
		_btn_tab_upgrade.modulate = Color(1.0, 0.96, 0.72) if current_tab == "upgrade" else Color(0.76, 0.76, 0.76)
		_btn_tab_plots.modulate = Color(1.0, 0.96, 0.72) if current_tab == "plots" else Color(0.76, 0.76, 0.76)

	for child in _list_vbox.get_children():
		child.queue_free()

	if current_tab == "upgrade":
		_populate_upgrade_tab(money_val)
	else:
		_populate_plots_tab(money_val)


func _populate_upgrade_tab(money_val: int) -> void:
	for lv_def in Ladang.MAIN_FARM_LEVELS:
		var lv: int = int(lv_def["level"])
		var r: Rect2i = lv_def["rect"]
		var tiles_count: int = r.size.x * r.size.y
		var cost: int = int(lv_def["cost"])
		var is_owned: bool = ladang.main_farm_level >= lv
		var is_next: bool = (lv == ladang.main_farm_level + 1)

		var badge_text: String = ""
		var badge_col: Color = Color(0.24, 0.50, 0.22, 1.0)
		if is_owned:
			badge_text = "DIMILIKI"
			badge_col = Color(0.22, 0.56, 0.24, 1.0)
		elif is_next:
			badge_text = "TERSEDIA"
			badge_col = Color(0.84, 0.52, 0.12, 1.0)
		else:
			badge_text = "BUTUH LV.%d" % (lv - 1)
			badge_col = Color(0.45, 0.36, 0.30, 1.0)

		var actions := HBoxContainer.new()
		actions.alignment = BoxContainer.ALIGNMENT_END

		var btn := Button.new()
		btn.custom_minimum_size = Vector2(144, 38)
		btn.focus_mode = Control.FOCUS_NONE
		btn.add_theme_font_size_override("font_size", 12)
		if is_owned:
			btn.text = "Sudah Aktif"
			btn.disabled = true
		elif is_next:
			btn.text = "Perluas\n%s" % _format_rupiah(cost)
			btn.disabled = money_val < cost
			btn.pressed.connect(_on_upgrade_main_pressed)
		else:
			btn.text = "Terkunci"
			btn.disabled = true
		actions.add_child(btn)

		var card := _create_card(
			"%s (%dx%d = %d petak)" % [String(lv_def["name"]), r.size.x, r.size.y, tiles_count],
			String(lv_def["desc"]),
			_format_rupiah(cost) if cost > 0 else "Gratis (Awal)",
			badge_text,
			badge_col,
			is_next,
			actions
		)
		_list_vbox.add_child(card)


func _populate_plots_tab(money_val: int) -> void:
	for p_def in Ladang.EXTRA_PLOT_DEFS:
		var pid: String = String(p_def["id"])
		var pname: String = String(p_def["name"])
		var loc: String = String(p_def["location"])
		var r: Rect2i = p_def["rect"]
		var tiles_count: int = r.size.x * r.size.y
		var cost: int = int(p_def["cost"])
		var is_owned: bool = ladang.is_plot_unlocked(pid)
		var is_focused: bool = (pid == _focus_plot_id and not is_owned)

		var badge_text: String = "DIMILIKI" if is_owned else ("DIPILIH" if is_focused else "DIJUAL")
		var badge_col: Color = Color(0.22, 0.56, 0.24, 1.0) if is_owned else (Color(0.84, 0.44, 0.12, 1.0) if is_focused else Color(0.76, 0.18, 0.16, 1.0))

		var actions := HBoxContainer.new()
		actions.alignment = BoxContainer.ALIGNMENT_END

		var btn := Button.new()
		btn.custom_minimum_size = Vector2(144, 38)
		btn.focus_mode = Control.FOCUS_NONE
		btn.add_theme_font_size_override("font_size", 12)
		if is_owned:
			btn.text = "Sudah Dibeli"
			btn.disabled = true
		else:
			btn.text = "Beli Kapling\n%s" % _format_rupiah(cost)
			btn.disabled = money_val < cost
			btn.pressed.connect(_on_buy_plot_pressed.bind(pid))
		actions.add_child(btn)

		var card := _create_card(
			"%s (%dx%d = +%d petak)" % [pname, r.size.x, r.size.y, tiles_count],
			"Lokasi: %s" % loc,
			_format_rupiah(cost),
			badge_text,
			badge_col,
			is_focused,
			actions
		)
		_list_vbox.add_child(card)


func _create_card(
	title: String,
	subtitle: String,
	price_text: String,
	badge_text: String,
	badge_col: Color,
	highlight: bool,
	action_box: Control
) -> PanelContainer:
	var card := PanelContainer.new()
	var bg := Color(0.99, 0.95, 0.83, 0.98) if highlight else Color(0.95, 0.89, 0.76, 0.96)
	var border := Color(0.96, 0.68, 0.18, 1.0) if highlight else Color(0.50, 0.32, 0.18, 0.95)
	card.add_theme_stylebox_override("panel", _make_flat_box(bg, border, 12, 8))

	var hbox := HBoxContainer.new()
	hbox.add_theme_constant_override("separation", 10)
	card.add_child(hbox)

	var info_col := VBoxContainer.new()
	info_col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	info_col.add_theme_constant_override("separation", 3)
	hbox.add_child(info_col)

	var top_line := HBoxContainer.new()
	top_line.add_theme_constant_override("separation", 8)
	info_col.add_child(top_line)

	var title_lbl := Label.new()
	title_lbl.text = title
	title_lbl.add_theme_font_size_override("font_size", 14)
	title_lbl.add_theme_color_override("font_color", Color(0.18, 0.11, 0.06))
	top_line.add_child(title_lbl)

	if not badge_text.is_empty():
		var badge_panel := PanelContainer.new()
		badge_panel.add_theme_stylebox_override("panel", _make_flat_box(badge_col, Color(1.0, 0.96, 0.82, 0.9), 7, 2))
		var badge_lbl := Label.new()
		badge_lbl.text = badge_text
		badge_lbl.add_theme_font_size_override("font_size", 11)
		badge_lbl.add_theme_color_override("font_color", Color(1.0, 0.98, 0.92))
		badge_panel.add_child(badge_lbl)
		top_line.add_child(badge_panel)

	var sub_lbl := Label.new()
	sub_lbl.text = subtitle
	sub_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	sub_lbl.add_theme_font_size_override("font_size", 13)
	sub_lbl.add_theme_color_override("font_color", Color(0.32, 0.21, 0.12))
	info_col.add_child(sub_lbl)

	var price_lbl := Label.new()
	price_lbl.text = "Harga: %s" % price_text
	price_lbl.add_theme_font_size_override("font_size", 13)
	price_lbl.add_theme_color_override("font_color", Color(0.14, 0.44, 0.14))
	info_col.add_child(price_lbl)

	hbox.add_child(action_box)
	return card


func _on_upgrade_main_pressed() -> void:
	if not ladang or not economy or not ladang.can_upgrade_main_farm():
		return
	var next_def: Dictionary = ladang.get_next_main_farm_upgrade()
	var cost: int = int(next_def.get("cost", 0))
	if economy.call("can_afford", cost) != true:
		_status_label.text = "Saldo Rupiah belum cukup! Panen & jual hasil kebun di toko dulu."
		if sfx and sfx.has_method("play"):
			sfx.call("play", "action_denied", -3.0, 0.05)
		return

	if economy.call("spend_money", cost) == true:
		if ladang.upgrade_main_farm():
			if sfx and sfx.has_method("play"):
				sfx.call("play", "land_expand", -1.0, 0.03)
			_status_label.text = "Berhasil! %s terbuka dan siap dicangkul!" % String(next_def.get("name", "Ladang Utama"))
			_refresh_view()


func _on_buy_plot_pressed(plot_id: String) -> void:
	if not ladang or not economy or ladang.is_plot_unlocked(plot_id):
		return
	var p_def: Dictionary = ladang.get_plot_def(plot_id)
	if p_def.is_empty():
		return
	var cost: int = int(p_def.get("cost", 0))
	if economy.call("can_afford", cost) != true:
		_status_label.text = "Saldo Rupiah belum cukup untuk membeli %s!" % String(p_def["name"])
		if sfx and sfx.has_method("play"):
			sfx.call("play", "action_denied", -3.0, 0.05)
		return

	if economy.call("spend_money", cost) == true:
		if ladang.unlock_plot(plot_id):
			if sfx and sfx.has_method("play"):
				sfx.call("play", "land_expand", -1.0, 0.03)
			var r: Rect2i = p_def["rect"]
			_status_label.text = "Selamat! %s (+%d petak) sekarang milikmu!" % [String(p_def["name"]), r.size.x * r.size.y]
			_refresh_view()


func _on_backdrop_gui_input(event: InputEvent) -> void:
	if not is_open:
		return
	var is_tap: bool = (event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT) \
		or (event is InputEventScreenTouch and event.pressed)
	if is_tap and _modal_panel and not _modal_panel.get_global_rect().has_point(event.position):
		close_panel()


func _on_money_changed(_new_money: int, _delta: int) -> void:
	if is_open:
		_refresh_view()


func _on_land_expanded(_kind: String, _id_or_level: String, _added_tiles: int) -> void:
	if is_open:
		_refresh_view()


func _make_flat_box(bg: Color, border: Color, pad_x: int, pad_y: int) -> StyleBoxFlat:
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


func _format_rupiah(amount: int) -> String:
	var raw := str(absi(amount))
	var parts: Array[String] = []
	var idx := raw.length()
	while idx > 0:
		var start := maxi(0, idx - 3)
		parts.push_front(raw.substr(start, idx - start))
		idx = start
	return "Rp %s" % ".".join(parts)
