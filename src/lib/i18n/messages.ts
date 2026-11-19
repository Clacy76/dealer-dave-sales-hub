// App UI strings (not Dave's customer chat). Missing keys fall back to English; coverage is reported honestly in the picker.
export const en = {
  "nav.myDay": "My Day", "nav.overview": "Overview", "nav.dashboard": "Dashboard", "nav.leads": "Leads", "nav.conversations": "Conversations",
  "nav.dealDesk": "Deal Desk", "nav.deals": "Deals", "nav.inventory": "Inventory", "nav.inventoryPrint": "Inventory & Print", "nav.print": "Print",
  "nav.settings": "Settings", "nav.myCard": "My Card", "nav.academy": "Academy", "nav.marketing": "Marketing", "nav.alerts": "Alerts", "nav.team": "Team",
  "nav.switchWorkspace": "Switch workspace", "nav.signOut": "Sign out", "nav.openMenu": "Open menu", "nav.closeMenu": "Close menu",
  "prefs.title": "Display & language", "prefs.mode": "Mode", "prefs.light": "Day", "prefs.dark": "Night", "prefs.system": "System",
  "prefs.colors": "Colors", "prefs.dealerDefault": "Dealership default", "prefs.language": "App language", "prefs.partial": "partial",
  "prefs.note": "D.A.I.V.E.'s customer chat language is set separately.", "prefs.brandPalette": "Dealership color palette",
  "prefs.brandHelp": "Default colors for your team. People who pick their own colors keep them.",
  "home.morning": "Good morning", "home.afternoon": "Good afternoon", "home.evening": "Good evening",
  "home.needsYou": "What needs you now", "home.spotlight": "Customer & Vehicle Spotlight", "home.activity": "Customer Activity",
  "home.viewAll": "View all", "home.myLeads": "My Leads", "home.myNumbers": "My Numbers", "home.recent": "Recent Activity", "home.moreTools": "More Tools",
  "home.quickActions": "Quick actions", "home.allClear": "You're all caught up",
  "home.welcome": "A new day on the showroom floor. Let's take care of your customers.",
  "home.messages": "Messages to reply", "home.followups": "Follow-ups due today", "home.appointments": "Upcoming appointments",
  "home.noVehicle": "No vehicle selected", "home.noLeads": "No leads yet", "home.noPhoto": "Vehicle photo unavailable",
  "home.illustration": "Illustrative showroom · not customer inventory", "home.openLead": "Open lead", "home.customer": "Customer",
  "leads.title": "Leads", "leads.subtitle": "Every customer, organized by where they are on the road to a sale.", "leads.add": "Add lead",
  "leads.search": "Search name, phone, email or vehicle", "leads.total": "Total leads", "leads.all": "All", "leads.none": "No leads match.",
  "leads.back": "Back to leads", "leads.roadToSale": "Road to Sale", "leads.nextStep": "Next step", "leads.vehicle": "Interested vehicle",
  "leads.conversation": "Latest conversation", "leads.facts": "What D.A.I.V.E. learned", "leads.salesperson": "Salesperson", "leads.unassigned": "Unassigned",
  "leads.status": "Status", "leads.source": "Source", "leads.contact": "Contact",
  "status.new": "New", "status.contacted": "Contacted", "status.qualified": "Qualified", "status.appointment": "Appointment",
  "status.negotiating": "Negotiating", "status.sold": "Sold", "status.lost": "Lost",
  "common.open": "Open", "common.loading": "Loading…", "common.save": "Save", "common.cancel": "Cancel",
} as const;
export type MsgKey = keyof typeof en;
type Dict = Partial<Record<MsgKey, string>>;

const es: Dict = {
  "nav.myDay": "Mi día", "nav.overview": "Resumen", "nav.dashboard": "Panel", "nav.leads": "Prospectos", "nav.conversations": "Conversaciones",
  "nav.dealDesk": "Mesa de negocios", "nav.deals": "Negocios", "nav.inventory": "Inventario", "nav.inventoryPrint": "Inventario e impresión", "nav.print": "Imprimir",
  "nav.settings": "Configuración", "nav.myCard": "Mi tarjeta", "nav.academy": "Academia", "nav.marketing": "Marketing", "nav.alerts": "Alertas", "nav.team": "Equipo",
  "nav.switchWorkspace": "Cambiar espacio", "nav.signOut": "Cerrar sesión", "nav.openMenu": "Abrir menú", "nav.closeMenu": "Cerrar menú",
  "prefs.title": "Pantalla e idioma", "prefs.mode": "Modo", "prefs.light": "Día", "prefs.dark": "Noche", "prefs.system": "Sistema",
  "prefs.colors": "Colores", "prefs.dealerDefault": "Predeterminado del concesionario", "prefs.language": "Idioma de la app", "prefs.partial": "parcial",
  "prefs.note": "El idioma del chat de D.A.I.V.E. con clientes se configura aparte.", "prefs.brandPalette": "Paleta de colores del concesionario",
  "prefs.brandHelp": "Colores predeterminados del equipo. Quien elija sus propios colores los conserva.",
  "home.morning": "Buenos días", "home.afternoon": "Buenas tardes", "home.evening": "Buenas noches",
  "home.needsYou": "Lo que necesita tu atención", "home.spotlight": "Cliente y vehículo destacado", "home.activity": "Actividad de clientes",
  "home.viewAll": "Ver todo", "home.myLeads": "Mis prospectos", "home.myNumbers": "Mis números", "home.recent": "Actividad reciente", "home.moreTools": "Más herramientas",
  "home.quickActions": "Acciones rápidas", "home.allClear": "Estás al día",
  "home.welcome": "Un nuevo día en el concesionario. Cuidemos a tus clientes.",
  "home.messages": "Mensajes por responder", "home.followups": "Seguimientos para hoy", "home.appointments": "Próximas citas",
  "home.noVehicle": "Sin vehículo seleccionado", "home.noLeads": "Aún no hay prospectos", "home.noPhoto": "Foto del vehículo no disponible",
  "home.illustration": "Concesionario ilustrativo · no es inventario del cliente", "home.openLead": "Abrir prospecto", "home.customer": "Cliente",
  "leads.title": "Prospectos", "leads.subtitle": "Cada cliente, organizado según su avance hacia la venta.", "leads.add": "Agregar prospecto",
  "leads.search": "Buscar nombre, teléfono, correo o vehículo", "leads.total": "Total de prospectos", "leads.all": "Todos", "leads.none": "Ningún prospecto coincide.",
  "leads.back": "Volver a prospectos", "leads.roadToSale": "Camino a la venta", "leads.nextStep": "Siguiente paso", "leads.vehicle": "Vehículo de interés",
  "leads.conversation": "Última conversación", "leads.facts": "Lo que D.A.I.V.E. aprendió", "leads.salesperson": "Vendedor", "leads.unassigned": "Sin asignar",
  "leads.status": "Estado", "leads.source": "Origen", "leads.contact": "Contacto",
  "status.new": "Nuevo", "status.contacted": "Contactado", "status.qualified": "Calificado", "status.appointment": "Cita",
  "status.negotiating": "Negociando", "status.sold": "Vendido", "status.lost": "Perdido",
  "common.open": "Abrir", "common.loading": "Cargando…", "common.save": "Guardar", "common.cancel": "Cancelar",
};
const fr: Dict = {
  "nav.myDay": "Ma journée", "nav.overview": "Vue d'ensemble", "nav.dashboard": "Tableau de bord", "nav.leads": "Prospects", "nav.conversations": "Conversations",
  "nav.dealDesk": "Bureau des ventes", "nav.deals": "Ventes", "nav.inventory": "Inventaire", "nav.inventoryPrint": "Inventaire et impression", "nav.print": "Impression",
  "nav.settings": "Paramètres", "nav.myCard": "Ma carte", "nav.academy": "Académie", "nav.marketing": "Marketing", "nav.alerts": "Alertes", "nav.team": "Équipe",
  "nav.switchWorkspace": "Changer d'espace", "nav.signOut": "Se déconnecter", "nav.openMenu": "Ouvrir le menu", "nav.closeMenu": "Fermer le menu",
  "prefs.title": "Affichage et langue", "prefs.mode": "Mode", "prefs.light": "Jour", "prefs.dark": "Nuit", "prefs.system": "Système",
  "prefs.colors": "Couleurs", "prefs.dealerDefault": "Par défaut du concessionnaire", "prefs.language": "Langue de l'application", "prefs.partial": "partiel",
  "prefs.note": "La langue du chat client de D.A.I.V.E. se règle séparément.",
  "home.morning": "Bonjour", "home.afternoon": "Bon après-midi", "home.evening": "Bonsoir",
  "home.needsYou": "Ce qui vous attend", "home.spotlight": "Client et véhicule à la une", "home.activity": "Activité clients",
  "home.viewAll": "Tout voir", "home.myLeads": "Mes prospects", "home.myNumbers": "Mes chiffres", "home.recent": "Activité récente", "home.moreTools": "Plus d'outils",
  "leads.title": "Prospects", "leads.add": "Ajouter un prospect", "leads.search": "Rechercher nom, téléphone, e-mail ou véhicule", "leads.all": "Tous",
  "leads.back": "Retour aux prospects", "leads.roadToSale": "Chemin vers la vente", "leads.vehicle": "Véhicule souhaité", "leads.salesperson": "Vendeur",
  "status.new": "Nouveau", "status.contacted": "Contacté", "status.qualified": "Qualifié", "status.appointment": "Rendez-vous",
  "status.negotiating": "En négociation", "status.sold": "Vendu", "status.lost": "Perdu",
  "common.open": "Ouvrir", "common.loading": "Chargement…",
};
const vi: Dict = {
  "nav.myDay": "Ngày của tôi", "nav.leads": "Khách tiềm năng", "nav.conversations": "Hội thoại", "nav.inventory": "Kho xe", "nav.settings": "Cài đặt",
  "nav.signOut": "Đăng xuất", "nav.switchWorkspace": "Đổi không gian làm việc", "nav.dealDesk": "Bàn giao dịch", "nav.alerts": "Cảnh báo",
  "prefs.title": "Hiển thị và ngôn ngữ", "prefs.mode": "Chế độ", "prefs.light": "Ngày", "prefs.dark": "Đêm", "prefs.system": "Hệ thống",
  "prefs.colors": "Màu sắc", "prefs.language": "Ngôn ngữ ứng dụng", "prefs.partial": "một phần",
  "home.morning": "Chào buổi sáng", "home.afternoon": "Chào buổi chiều", "home.evening": "Chào buổi tối", "home.viewAll": "Xem tất cả",
  "leads.title": "Khách tiềm năng", "leads.add": "Thêm khách", "leads.all": "Tất cả",
  "status.new": "Mới", "status.contacted": "Đã liên hệ", "status.sold": "Đã bán", "status.lost": "Mất",
};
const zh: Dict = {
  "nav.myDay": "我的一天", "nav.leads": "潜在客户", "nav.conversations": "对话", "nav.inventory": "库存", "nav.settings": "设置", "nav.signOut": "退出登录",
  "nav.switchWorkspace": "切换工作区", "nav.dealDesk": "交易台", "nav.alerts": "提醒",
  "prefs.title": "显示与语言", "prefs.mode": "模式", "prefs.light": "日间", "prefs.dark": "夜间", "prefs.system": "跟随系统", "prefs.colors": "配色", "prefs.language": "应用语言", "prefs.partial": "部分",
  "home.morning": "早上好", "home.afternoon": "下午好", "home.evening": "晚上好", "home.viewAll": "查看全部",
  "leads.title": "潜在客户", "leads.add": "添加客户", "leads.all": "全部",
  "status.new": "新", "status.contacted": "已联系", "status.sold": "已售出", "status.lost": "已流失",
};
const ko: Dict = {
  "nav.myDay": "나의 하루", "nav.leads": "잠재 고객", "nav.conversations": "대화", "nav.inventory": "재고", "nav.settings": "설정", "nav.signOut": "로그아웃",
  "nav.switchWorkspace": "작업 공간 전환", "nav.alerts": "알림",
  "prefs.title": "화면 및 언어", "prefs.mode": "모드", "prefs.light": "주간", "prefs.dark": "야간", "prefs.system": "시스템", "prefs.colors": "색상", "prefs.language": "앱 언어", "prefs.partial": "일부",
  "home.morning": "좋은 아침입니다", "home.afternoon": "좋은 오후입니다", "home.evening": "좋은 저녁입니다", "home.viewAll": "모두 보기",
  "leads.title": "잠재 고객", "leads.add": "고객 추가", "leads.all": "전체",
  "status.new": "신규", "status.sold": "판매됨",
};
const ar: Dict = {
  "nav.myDay": "يومي", "nav.overview": "نظرة عامة", "nav.leads": "العملاء المحتملون", "nav.conversations": "المحادثات", "nav.dealDesk": "مكتب الصفقات",
  "nav.inventory": "المخزون", "nav.settings": "الإعدادات", "nav.alerts": "التنبيهات", "nav.signOut": "تسجيل الخروج", "nav.switchWorkspace": "تبديل مساحة العمل",
  "nav.openMenu": "فتح القائمة", "nav.closeMenu": "إغلاق القائمة",
  "prefs.title": "العرض واللغة", "prefs.mode": "الوضع", "prefs.light": "نهاري", "prefs.dark": "ليلي", "prefs.system": "النظام", "prefs.colors": "الألوان",
  "prefs.language": "لغة التطبيق", "prefs.partial": "جزئي", "prefs.note": "تُضبط لغة دردشة D.A.I.V.E. مع العملاء بشكل منفصل.",
  "home.morning": "صباح الخير", "home.afternoon": "مساء الخير", "home.evening": "مساء الخير", "home.viewAll": "عرض الكل",
  "home.activity": "نشاط العملاء", "home.myLeads": "عملائي", "home.moreTools": "أدوات أخرى",
  "leads.title": "العملاء المحتملون", "leads.add": "إضافة عميل", "leads.all": "الكل", "leads.back": "العودة إلى العملاء",
  "status.new": "جديد", "status.contacted": "تم التواصل", "status.sold": "تم البيع", "status.lost": "خسارة",
};
const ur: Dict = {
  "nav.myDay": "میرا دن", "nav.leads": "ممکنہ گاہک", "nav.inventory": "انوینٹری", "nav.settings": "ترتیبات", "nav.signOut": "سائن آؤٹ",
  "prefs.title": "ڈسپلے اور زبان", "prefs.light": "دن", "prefs.dark": "رات", "prefs.system": "سسٹم", "prefs.colors": "رنگ", "prefs.language": "ایپ کی زبان", "prefs.partial": "جزوی",
  "home.morning": "صبح بخیر", "home.viewAll": "سب دیکھیں", "leads.title": "ممکنہ گاہک",
};
export const DICTS: Record<string, Dict> = { en, es, fr, vi, "zh-CN": zh, ko, ar, ur };
const total = Object.keys(en).length;
export const coverage = (lang: string) => Math.round((Object.keys(DICTS[lang] ?? {}).length / total) * 100);
export function translate(lang: string, key: MsgKey): string { return DICTS[lang]?.[key] ?? en[key]; }
const NAV: Record<string, MsgKey> = { "My Day": "nav.myDay", Overview: "nav.overview", Dashboard: "nav.dashboard", Leads: "nav.leads", Conversations: "nav.conversations", "Deal Desk": "nav.dealDesk", Deals: "nav.deals", Inventory: "nav.inventory", "Inventory & Print": "nav.inventoryPrint", Print: "nav.print", Settings: "nav.settings", "My Card": "nav.myCard", Academy: "nav.academy", Marketing: "nav.marketing", Alerts: "nav.alerts", Team: "nav.team" };
/** Translates a nav label when a key exists; otherwise shows the original English label. */
export const navLabel = (lang: string, label: string) => (NAV[label] ? translate(lang, NAV[label]) : label);
export const STATUS_KEYS: Record<string, MsgKey> = { new: "status.new", contacted: "status.contacted", qualified: "status.qualified", appointment: "status.appointment", negotiating: "status.negotiating", sold: "status.sold", lost: "status.lost" };
