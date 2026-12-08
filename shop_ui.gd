extends CanvasLayer
class_name ShopUI

## Antarmuka Toko Beli & Jual bergaya pixel kayu hangat (Mobile & Desktop):
## - Mendukung katalog & promo berbeda untuk Indo Market dan Betamart.
## - Tab BELI: beli benih (Padi, Cabai, Jagung) & Pupuk Organik (1x / 5x).
## - Tab JUAL PANEN: jual hasil panen satuan, per jenis, atau Jual Semua sekaligus!

const TEX_PANEL_WOOD: Texture2D = preload("res://sprites/ui/panel_tas.png")
const TEX_SLOT_BG: Texture2D = preload("res://sprites/ui/slot_bg.png")
const PATH_ICON_KOIN: String = "res://sprites/ui/icon_koin.png"

const STORE_CONFIGS: Dictionary = {
	"indomaret": {
		"title": "INDO MARKET KAMPUNG",
		"subtitle": "Promo Indo Market: Benih Padi -10% & Harga Jual Padi +10%!",
		"accent": Color(0.08, 0.30, 0.72, 1.0),
		"border": Color(0.99, 0.82, 0.24, 1.0),
		"catalog": ["benih_padi", "benih_cabai", "benih_jagung", "pupuk_organik"],
		"buy_mult": {
			"benih_padi": 0.90,
		},
		"sell_mult": {
			"panen_padi": 1.10,
		},
	},
	"betamart": {
		"title": "BETAMART KAMPUNG",
		"subtitle": "Promo Betamart: Benih Cabai/Jagung -10% & Jual Cabai/Jagung +10%!",
		"accent": Color(0.78, 0.14, 0.17, 1.0),
		"border": Color(0.99, 0.85, 0.28, 1.0),
		"catalog": ["benih_cabai", "benih_jagung", "benih_padi", "pupuk_organik"],
		"buy_mult": {
			"benih_cabai": 0.90,
			"benih_jagung": 0.90,
		},
		"sell_mult": {
			"panen_cabai": 1.10,
			"panen_jagung": 1.10,
		},
	},
}

@export var economy_node: NodePath = ^"../EconomyManager"
@export var inventory_node: NodePath = ^"../InventoryData"
@export var sfx_node: NodePath = ^"../SfxManager"
@export var time_weather_node: NodePath = ^"../TimeWeatherManager"
@export var loadout_ui_node: NodePath = ^"../LoadoutUI"

var economy: Node = null
var inventory: Node = null
var sfx: Node = null
var time_weather: Node = null
var loadout_ui: Node = null

var is_open: bool = false
var current_store_id: String = "indomaret"
var current_tab: String = "buy"

var _backdrop: ColorRect = null
var _modal_panel: NinePatchRect = null
var _header_bar: PanelContainer = null
var _title_label: Label = null
var _promo_bar: PanelContainer = null
var _promo_label: Label = null
var _balance_label: Label = null
var _btn_tab_buy: Button = null
var _btn_tab_sell: Button = null
var _list_vbox: VBoxContainer = null
var _status_label: Label = null
var _btn_sell_all: Button = null

signal shop_opened(store_id: String)
signal shop_closed(store_id: String)


func _ready() -> void:
	layer = 22
	visible = false

	economy = get_node_or_null(economy_node)
	inventory = get_node_or_null(inventory_node)
	sfx = get_node_or_null(sfx_node)
	time_weather = get_node_or_null(time_weather_node)
	loadout_ui = get_node_or_null(loadout_ui_node)

	var parent := get_parent()
	if parent:
		if not economy:
			economy = parent.get_node_or_null("EconomyManager")
		if not inventory:
			inventory = parent.get_node_or_null("InventoryData")
		if not sfx:
			sfx = parent.get_node_or_null("SfxManager")
		if not time_weather:
			time_weather = parent.get_node_or_null("TimeWeatherManager")
		if not loadout_ui:
			loadout_ui = parent.get_node_or_null("LoadoutUI")

	_build_ui()

	if economy and economy.has_signal("money_changed"):
		economy.connect("money_changed", _on_economy_or_inv_changed)
	if inventory and inventory.has_signal("inventory_changed"):
		inventory.connect("inventory_changed", _on_inventory_changed)


func _unhandled_input(event: InputEvent) -> void:
	if not is_open:
		return
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == KEY_ESCAPE:
			close_shop()
			get_viewport().set_input_as_handled()


func _build_ui() -> void:
	_backdrop = ColorRect.new()
	_backdrop.name = "ShopBackdrop"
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
	_modal_panel.name = "ShopPanel"
	_modal_panel.texture = TEX_PANEL_WOOD
	_modal_panel.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_modal_panel.patch_margin_left = 20
	_modal_panel.patch_margin_top = 20
	_modal_panel.patch_margin_right = 20
	_modal_panel.patch_margin_bottom = 20
	_modal_panel.custom_minimum_size = Vector2(736.0, 484.0)
	_modal_panel.clip_contents = true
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

	# --- 1. HEADER TOKO + SALDO + TOMBOL TUTUP ---
	_header_bar = PanelContainer.new()
	_header_bar.add_theme_stylebox_override("panel", _make_flat_box(Color(0.08, 0.30, 0.72, 1.0), Color(0.99, 0.82, 0.24, 1.0), 10, 6))
	root_vbox.add_child(_header_bar)

	var header_hbox := HBoxContainer.new()
	header_hbox.add_theme_constant_override("separation", 10)
	_header_bar.add_child(header_hbox)

	_title_label = Label.new()
	_title_label.text = "INDO MARKET KAMPUNG"
	_title_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_title_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_title_label.clip_text = true
	_title_label.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_title_label.add_theme_font_size_override("font_size", 15)
	_title_label.add_theme_color_override("font_color", Color(1.0, 0.98, 0.90))
	_title_label.add_theme_color_override("font_outline_color", Color(0.10, 0.06, 0.08))
	_title_label.add_theme_constant_override("outline_size", 3)
	header_hbox.add_child(_title_label)

	var coin_pill := PanelContainer.new()
	coin_pill.add_theme_stylebox_override("panel", _make_flat_box(Color(0.22, 0.14, 0.08, 0.95), Color(0.95, 0.76, 0.26, 1.0), 8, 4))
	header_hbox.add_child(coin_pill)

	var coin_row := HBoxContainer.new()
	coin_row.add_theme_constant_override("separation", 6)
	coin_pill.add_child(coin_row)

	var coin_icon := TextureRect.new()
	coin_icon.texture = _load_texture_safe(PATH_ICON_KOIN)
	coin_icon.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	coin_icon.custom_minimum_size = Vector2(22.0, 22.0)
	coin_icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	coin_icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	coin_row.add_child(coin_icon)

	_balance_label = Label.new()
	_balance_label.text = "Rp 15.000"
	_balance_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_balance_label.add_theme_font_size_override("font_size", 14)
	_balance_label.add_theme_color_override("font_color", Color(1.0, 0.92, 0.45))
	_balance_label.add_theme_color_override("font_outline_color", Color(0.14, 0.08, 0.04))
	_balance_label.add_theme_constant_override("outline_size", 3)
	coin_row.add_child(_balance_label)

	var btn_close := Button.new()
	btn_close.text = " X "
	btn_close.custom_minimum_size = Vector2(36.0, 32.0)
	btn_close.focus_mode = Control.FOCUS_NONE
	btn_close.pressed.connect(close_shop)
	header_hbox.add_child(btn_close)

	# --- 2. BANNER PROMO TOKO ---
	_promo_bar = PanelContainer.new()
	_promo_bar.add_theme_stylebox_override("panel", _make_flat_box(Color(0.98, 0.93, 0.78, 0.95), Color(0.76, 0.56, 0.26, 1.0), 10, 4))
	root_vbox.add_child(_promo_bar)

	_promo_label = Label.new()
	_promo_label.text = "Promo toko!"
	_promo_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_promo_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_promo_label.custom_minimum_size = Vector2(120.0, 0.0)
	_promo_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_promo_label.add_theme_font_size_override("font_size", 12)
	_promo_label.add_theme_color_override("font_color", Color(0.32, 0.16, 0.06))
	_promo_bar.add_child(_promo_label)

	# --- 3. TAB BELI & JUAL ---
	var tab_row := HBoxContainer.new()
	tab_row.add_theme_constant_override("separation", 8)
	root_vbox.add_child(tab_row)

	_btn_tab_buy = Button.new()
	_btn_tab_buy.text = "BELI BENIH & PUPUK"
	_btn_tab_buy.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_btn_tab_buy.custom_minimum_size = Vector2(0.0, 36.0)
	_btn_tab_buy.focus_mode = Control.FOCUS_NONE
	_btn_tab_buy.pressed.connect(_select_tab.bind("buy"))
	tab_row.add_child(_btn_tab_buy)

	_btn_tab_sell = Button.new()
	_btn_tab_sell.text = "JUAL PANEN"
	_btn_tab_sell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_btn_tab_sell.custom_minimum_size = Vector2(0.0, 36.0)
	_btn_tab_sell.focus_mode = Control.FOCUS_NONE
	_btn_tab_sell.pressed.connect(_select_tab.bind("sell"))
	tab_row.add_child(_btn_tab_sell)

	# --- 4. DAFTAR BARANG (SCROLLABLE) ---
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	root_vbox.add_child(scroll)

	_list_vbox = VBoxContainer.new()
	_list_vbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_list_vbox.add_theme_constant_override("separation", 8)
	scroll.add_child(_list_vbox)

	# --- 5. FOOTER STATUS & JUAL SEMUA ---
	var footer_row := HBoxContainer.new()
	footer_row.add_theme_constant_override("separation", 10)
	root_vbox.add_child(footer_row)

	_status_label = Label.new()
	_status_label.text = "Pilih barang yang ingin dibeli atau dijual."
	_status_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_status_label.custom_minimum_size = Vector2(120.0, 0.0)
	_status_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_status_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_status_label.add_theme_font_size_override("font_size", 12)
	_status_label.add_theme_color_override("font_color", Color(0.28, 0.16, 0.08))
	footer_row.add_child(_status_label)

	_btn_sell_all = Button.new()
	_btn_sell_all.text = "JUAL SEMUA PANEN"
	_btn_sell_all.custom_minimum_size = Vector2(226.0, 38.0)
	_btn_sell_all.focus_mode = Control.FOCUS_NONE
	_btn_sell_all.visible = false
	_btn_sell_all.pressed.connect(_on_sell_all_pressed)
	footer_row.add_child(_btn_sell_all)


func open_shop(store_id: String = "indomaret", default_tab: String = "buy") -> void:
	if not STORE_CONFIGS.has(store_id):
		store_id = "indomaret"
	current_store_id = store_id
	current_tab = default_tab if (default_tab == "buy" or default_tab == "sell") else "buy"

	if loadout_ui and loadout_ui.get("is_storage_open") == true and loadout_ui.has_method("toggle_storage_panel"):
		loadout_ui.call("toggle_storage_panel")

	is_open = true
	visible = true
	if _backdrop:
		_backdrop.visible = true
		_backdrop.mouse_filter = Control.MOUSE_FILTER_STOP

	if time_weather and time_weather.has_method("push_pause"):
		time_weather.call("push_pause", "shop")
	if sfx and sfx.has_method("play"):
		sfx.call("play", "ui_open", -2.5, 0.04)

	_apply_store_theme()
	_set_status("Selamat berbelanja! Tap tombol untuk beli atau jual.", Color(0.28, 0.16, 0.08))
	_refresh_shop_view()

	if _modal_panel:
		var vp := get_viewport().get_visible_rect().size
		var target_w := minf(736.0, maxf(320.0, vp.x - 24.0))
		var target_h := minf(484.0, maxf(300.0, vp.y - 24.0))
		_modal_panel.custom_minimum_size = Vector2(target_w, target_h)
		_modal_panel.pivot_offset = _modal_panel.custom_minimum_size * 0.5
		_modal_panel.scale = Vector2(0.92, 0.92)
		_modal_panel.modulate.a = 0.0
		var tw := create_tween()
		tw.tween_property(_modal_panel, "scale", Vector2.ONE, 0.16).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		tw.parallel().tween_property(_modal_panel, "modulate:a", 1.0, 0.14)

	shop_opened.emit(current_store_id)


func close_shop() -> void:
	if not is_open:
		return
	is_open = false
	visible = false
	if _backdrop:
		_backdrop.visible = false
		_backdrop.mouse_filter = Control.MOUSE_FILTER_IGNORE

	if time_weather and time_weather.has_method("pop_pause"):
		time_weather.call("pop_pause", "shop")
	if sfx and sfx.has_method("play"):
		sfx.call("play", "ui_click", -3.0, 0.04)

	shop_closed.emit(current_store_id)


func is_point_over_ui(_screen_pos: Vector2) -> bool:
	return is_open


func _select_tab(tab_name: String) -> void:
	if current_tab == tab_name:
		return
	current_tab = tab_name
	if sfx and sfx.has_method("play"):
		sfx.call("play", "ui_click", -3.0, 0.05)
	_refresh_shop_view()


func _apply_store_theme() -> void:
	var cfg: Dictionary = STORE_CONFIGS.get(current_store_id, STORE_CONFIGS["indomaret"])
	if _title_label:
		_title_label.text = String(cfg.get("title", "TOKO DESA"))
	if _promo_label:
		_promo_label.text = String(cfg.get("subtitle", ""))
	if _header_bar:
		var accent: Color = cfg.get("accent", Color(0.08, 0.30, 0.72, 1.0))
		var border: Color = cfg.get("border", Color(0.99, 0.82, 0.24, 1.0))
		_header_bar.add_theme_stylebox_override("panel", _make_flat_box(accent, border, 10, 6))


func _get_store_buy_price(item_id: String) -> int:
	if not inventory:
		return 0
	var base: int = int(inventory.call("get_item_buy_price", item_id))
	var cfg: Dictionary = STORE_CONFIGS.get(current_store_id, {})
	var mults: Dictionary = cfg.get("buy_mult", {})
	var mult := float(mults.get(item_id, 1.0))
	return int(round(float(base) * mult))


func _get_store_sell_price(item_id: String) -> int:
	if not inventory:
		return 0
	var base: int = int(inventory.call("get_item_sell_price", item_id))
	var cfg: Dictionary = STORE_CONFIGS.get(current_store_id, {})
	var mults: Dictionary = cfg.get("sell_mult", {})
	var mult := float(mults.get(item_id, 1.0))
	return int(round(float(base) * mult))


func _refresh_shop_view() -> void:
	if not is_open or not _list_vbox:
		return

	if _balance_label and economy:
		_balance_label.text = _format_rupiah(int(economy.get("money")), false)

	# Hitung total hasil panen yang bisa dijual untuk badge tab Jual
	var crops: Array = []
	if inventory and inventory.has_method("get_sellable_crops"):
		crops = inventory.call("get_sellable_crops")
	var total_crop_qty := 0
	var total_crop_value := 0
	for c in crops:
		var qty := int(c.get("count", 0))
		var unit := _get_store_sell_price(String(c.get("id", "")))
		total_crop_qty += qty
		total_crop_value += qty * unit

	if _btn_tab_buy:
		_btn_tab_buy.text = "BELI BENIH & PUPUK"
		_style_tab_button(_btn_tab_buy, current_tab == "buy")
	if _btn_tab_sell:
		_btn_tab_sell.text = "JUAL PANEN (%d)" % total_crop_qty if total_crop_qty > 0 else "JUAL PANEN"
		_style_tab_button(_btn_tab_sell, current_tab == "sell")

	# Bersihkan daftar baris lama
	for child in _list_vbox.get_children():
		child.queue_free()

	if current_tab == "buy":
		_build_buy_rows()
		if _btn_sell_all:
			_btn_sell_all.visible = false
	else:
		_build_sell_rows(crops)
		if _btn_sell_all:
			_btn_sell_all.visible = total_crop_qty > 0
			_btn_sell_all.text = "JUAL SEMUA (+%s)" % _format_rupiah(total_crop_value, false)


func _build_buy_rows() -> void:
	if not inventory:
		return
	var cfg: Dictionary = STORE_CONFIGS.get(current_store_id, STORE_CONFIGS["indomaret"])
	var catalog: Array = cfg.get("catalog", [])
	var buy_mults: Dictionary = cfg.get("buy_mult", {})

	for raw_id in catalog:
		var item_id := String(raw_id)
		var def: Dictionary = inventory.call("get_item_def", item_id)
		if def.is_empty():
			continue

		var unit_price := _get_store_buy_price(item_id)
		var has_discount := float(buy_mults.get(item_id, 1.0)) < 0.99
		var owned: int = int(inventory.call("get_total_count", item_id))
		var can_1 := economy != null and bool(economy.call("can_afford", unit_price)) and bool(inventory.call("can_add_item", item_id, 1))
		var can_5 := economy != null and bool(economy.call("can_afford", unit_price * 5)) and bool(inventory.call("can_add_item", item_id, 5))

		var row_card := _create_item_row_card(
			item_id,
			String(def.get("name", item_id)),
			"HEMAT -10%" if has_discount else "",
			Color(0.14, 0.56, 0.24),
			"%s  |  Di Tas: %d" % [String(def.get("desc", "")), owned],
			_format_rupiah(unit_price, false)
		)
		var action_box: HBoxContainer = row_card["actions"]

		var btn1 := Button.new()
		btn1.text = "Beli 1"
		btn1.custom_minimum_size = Vector2(84.0, 36.0)
		btn1.focus_mode = Control.FOCUS_NONE
		btn1.disabled = not can_1
		btn1.pressed.connect(_on_buy_item.bind(item_id, 1))
		action_box.add_child(btn1)

		var btn5 := Button.new()
		btn5.text = "Beli 5"
		btn5.custom_minimum_size = Vector2(84.0, 36.0)
		btn5.focus_mode = Control.FOCUS_NONE
		btn5.disabled = not can_5
		btn5.pressed.connect(_on_buy_item.bind(item_id, 5))
		action_box.add_child(btn5)

		_list_vbox.add_child(row_card["panel"])


func _build_sell_rows(crops: Array) -> void:
	var cfg: Dictionary = STORE_CONFIGS.get(current_store_id, STORE_CONFIGS["indomaret"])
	var sell_mults: Dictionary = cfg.get("sell_mult", {})

	if crops.is_empty():
		var empty_panel := PanelContainer.new()
		empty_panel.add_theme_stylebox_override("panel", _make_flat_box(Color(0.96, 0.91, 0.80, 0.92), Color(0.68, 0.50, 0.30, 1.0), 16, 26))
		var lbl := Label.new()
		lbl.text = "Belum ada hasil panen di tas.\nYuk panen Padi, Cabai Merah, atau Jagung di ladang dulu!"
		lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		lbl.add_theme_font_size_override("font_size", 13)
		lbl.add_theme_color_override("font_color", Color(0.36, 0.22, 0.12))
		empty_panel.add_child(lbl)
		_list_vbox.add_child(empty_panel)
		return

	for crop in crops:
		var item_id := String(crop.get("id", ""))
		var item_name := String(crop.get("name", item_id))
		var qty := int(crop.get("count", 0))
		var unit_price := _get_store_sell_price(item_id)
		var has_bonus := float(sell_mults.get(item_id, 1.0)) > 1.01

		var row_card := _create_item_row_card(
			item_id,
			"%s (x%d)" % [item_name, qty],
			"BONUS +10%" if has_bonus else "",
			Color(0.76, 0.38, 0.06),
			"Total jika dijual semua: %s" % _format_rupiah(unit_price * qty, false),
			"%s / pcs" % _format_rupiah(unit_price, false)
		)
		var action_box: HBoxContainer = row_card["actions"]

		var btn1 := Button.new()
		btn1.text = "Jual 1"
		btn1.custom_minimum_size = Vector2(84.0, 36.0)
		btn1.focus_mode = Control.FOCUS_NONE
		btn1.pressed.connect(_on_sell_item.bind(item_id, 1))
		action_box.add_child(btn1)

		var btn_all := Button.new()
		btn_all.text = "Jual Semua"
		btn_all.custom_minimum_size = Vector2(122.0, 36.0)
		btn_all.focus_mode = Control.FOCUS_NONE
		btn_all.pressed.connect(_on_sell_item.bind(item_id, qty))
		action_box.add_child(btn_all)

		_list_vbox.add_child(row_card["panel"])


func _create_item_row_card(
	item_id: String,
	title_text: String,
	badge_text: String,
	badge_color: Color,
	desc_text: String,
	price_text: String
) -> Dictionary:
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", _make_flat_box(Color(0.98, 0.94, 0.85, 0.96), Color(0.62, 0.44, 0.24, 1.0), 10, 8))

	var hbox := HBoxContainer.new()
	hbox.add_theme_constant_override("separation", 10)
	card.add_child(hbox)

	# Kotak ikon pixel
	var slot_box := Control.new()
	slot_box.custom_minimum_size = Vector2(48.0, 48.0)
	slot_box.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	hbox.add_child(slot_box)

	var slot_bg := TextureRect.new()
	slot_bg.texture = TEX_SLOT_BG
	slot_bg.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	slot_bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	slot_bg.stretch_mode = TextureRect.STRETCH_SCALE
	slot_bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	slot_box.add_child(slot_bg)

	var icon := TextureRect.new()
	icon.texture = inventory.call("get_item_icon", item_id) as Texture2D if inventory else null
	icon.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	icon.set_anchors_preset(Control.PRESET_FULL_RECT)
	icon.offset_left = 6.0
	icon.offset_right = -6.0
	icon.offset_top = 6.0
	icon.offset_bottom = -6.0
	slot_box.add_child(icon)

	# Kolom informasi nama + badge promo + harga + deskripsi
	var info_col := VBoxContainer.new()
	info_col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	info_col.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	info_col.custom_minimum_size = Vector2(140.0, 0.0)
	info_col.add_theme_constant_override("separation", 3)
	hbox.add_child(info_col)

	var top_line := HBoxContainer.new()
	top_line.add_theme_constant_override("separation", 8)
	info_col.add_child(top_line)

	var name_lbl := Label.new()
	name_lbl.text = title_text
	name_lbl.add_theme_font_size_override("font_size", 13)
	name_lbl.add_theme_color_override("font_color", Color(0.22, 0.11, 0.05))
	top_line.add_child(name_lbl)

	if not badge_text.is_empty():
		var badge_panel := PanelContainer.new()
		badge_panel.add_theme_stylebox_override("panel", _make_flat_box(badge_color, Color(1.0, 0.95, 0.72, 0.9), 6, 2))
		var badge_lbl := Label.new()
		badge_lbl.text = badge_text
		badge_lbl.add_theme_font_size_override("font_size", 11)
		badge_lbl.add_theme_color_override("font_color", Color(1.0, 0.98, 0.90))
		badge_panel.add_child(badge_lbl)
		top_line.add_child(badge_panel)

	var price_lbl := Label.new()
	price_lbl.text = price_text
	price_lbl.add_theme_font_size_override("font_size", 12)
	price_lbl.add_theme_color_override("font_color", Color(0.62, 0.34, 0.04))
	info_col.add_child(price_lbl)

	var desc_lbl := Label.new()
	desc_lbl.text = desc_text
	desc_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	desc_lbl.custom_minimum_size = Vector2(140.0, 0.0)
	desc_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	desc_lbl.add_theme_font_size_override("font_size", 12)
	desc_lbl.add_theme_color_override("font_color", Color(0.36, 0.24, 0.16))
	info_col.add_child(desc_lbl)

	# Kolom tombol aksi
	var actions := HBoxContainer.new()
	actions.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	actions.add_theme_constant_override("separation", 6)
	hbox.add_child(actions)

	return { "panel": card, "actions": actions }


func _on_buy_item(item_id: String, qty: int) -> void:
	if not inventory or not economy or qty <= 0:
		return
	var unit_price := _get_store_buy_price(item_id)
	var total_cost := unit_price * qty
	var item_name: String = String(inventory.call("get_item_name", item_id))

	if not bool(economy.call("can_afford", total_cost)):
		if sfx and sfx.has_method("play"):
			sfx.call("play", "action_denied", -3.0, 0.05)
		_set_status("Uang tidak cukup! Butuh %s." % _format_rupiah(total_cost, false), Color(0.68, 0.14, 0.12))
		return

	if not bool(inventory.call("can_add_item", item_id, qty)):
		if sfx and sfx.has_method("play"):
			sfx.call("play", "action_denied", -3.0, 0.05)
		_set_status("Tas penuh! Jual hasil panen atau rapikan tas dulu.", Color(0.68, 0.14, 0.12))
		return

	if bool(economy.call("record_purchase", item_id, item_name, qty, total_cost)):
		inventory.call("add_item", item_id, qty)
		if sfx and sfx.has_method("play"):
			sfx.call("play", "coin_spend", -1.5, 0.04)
		_set_status("Berhasil beli %dx %s (-%s)!" % [qty, item_name, _format_rupiah(total_cost, false)], Color(0.12, 0.46, 0.16))
		_refresh_shop_view()


func _on_sell_item(item_id: String, qty: int) -> void:
	if not inventory or not economy or qty <= 0:
		return
	var owned: int = int(inventory.call("get_total_count", item_id))
	var sell_qty := mini(owned, qty)
	if sell_qty <= 0:
		if sfx and sfx.has_method("play"):
			sfx.call("play", "action_denied", -3.0, 0.05)
		return

	var removed: int = int(inventory.call("remove_item", item_id, sell_qty))
	if removed <= 0:
		return

	var unit_price := _get_store_sell_price(item_id)
	var revenue := unit_price * removed
	var item_name: String = String(inventory.call("get_item_name", item_id))
	economy.call("record_sale", item_id, item_name, removed, revenue)

	if sfx and sfx.has_method("play"):
		sfx.call("play", "coin_cash", -1.5, 0.05)
	_set_status("Terjual %dx %s (+%s)!" % [removed, item_name, _format_rupiah(revenue, false)], Color(0.12, 0.46, 0.16))
	_refresh_shop_view()


func _on_sell_all_pressed() -> void:
	if not inventory or not economy:
		return
	var crops: Array = inventory.call("get_sellable_crops")
	if crops.is_empty():
		return

	var grand_total := 0
	var total_items := 0
	for crop in crops:
		var item_id := String(crop.get("id", ""))
		var item_name := String(crop.get("name", item_id))
		var qty := int(crop.get("count", 0))
		if qty <= 0:
			continue
		var removed: int = int(inventory.call("remove_item", item_id, qty))
		if removed > 0:
			var rev := _get_store_sell_price(item_id) * removed
			economy.call("record_sale", item_id, item_name, removed, rev)
			grand_total += rev
			total_items += removed

	if total_items > 0:
		if sfx and sfx.has_method("play"):
			sfx.call("play", "coin_cash", -1.0, 0.03)
		_set_status("Semua panen (%d item) terjual! Total +%s" % [total_items, _format_rupiah(grand_total, false)], Color(0.12, 0.46, 0.16))
		_refresh_shop_view()


func _set_status(msg: String, col: Color) -> void:
	if not _status_label:
		return
	_status_label.text = msg
	_status_label.add_theme_color_override("font_color", col)


func _style_tab_button(btn: Button, active: bool) -> void:
	if active:
		btn.add_theme_stylebox_override("normal", _make_flat_box(Color(0.58, 0.36, 0.16, 1.0), Color(1.0, 0.88, 0.42, 1.0), 10, 6))
		btn.add_theme_stylebox_override("hover", _make_flat_box(Color(0.64, 0.40, 0.18, 1.0), Color(1.0, 0.92, 0.52, 1.0), 10, 6))
		btn.add_theme_color_override("font_color", Color(1.0, 0.98, 0.88))
	else:
		btn.add_theme_stylebox_override("normal", _make_flat_box(Color(0.28, 0.18, 0.11, 0.92), Color(0.64, 0.48, 0.28, 1.0), 10, 6))
		btn.add_theme_stylebox_override("hover", _make_flat_box(Color(0.36, 0.24, 0.14, 0.96), Color(0.84, 0.66, 0.36, 1.0), 10, 6))
		btn.add_theme_color_override("font_color", Color(0.88, 0.80, 0.68))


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


func _on_backdrop_gui_input(event: InputEvent) -> void:
	if not is_open:
		return
	var is_tap: bool = (event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT) \
		or (event is InputEventScreenTouch and event.pressed)
	if is_tap and _modal_panel and not _modal_panel.get_global_rect().has_point(event.position):
		close_shop()


func _on_economy_or_inv_changed(_new_money: int, _delta: int) -> void:
	if is_open:
		_refresh_shop_view()


func _on_inventory_changed() -> void:
	if is_open:
		_refresh_shop_view()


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
