import {
    ArrowUpDown, Bot, Building2, CalendarDays, ChevronRight, ChartNoAxesCombined, Check,
    ChevronLeft, ClipboardList, Clock, CreditCard, Download, Eye, LayoutDashboard, ListFilter, LogOut,
    LoaderCircle, Pause, Package, Pencil, Phone, PhoneCall, PhoneMissed, PhoneOff, Play, Plus, Radio,
    Send, SlidersHorizontal, CircleStop, Trash2, TriangleAlert, Wallet, UsersRound, UserRound, X, RefreshCw, type LucideIcon,
} from 'lucide-react';
import type { IconName } from '../icon-types';

const icons: Record<IconName, LucideIcon> = {
    overview: LayoutDashboard,
    organizations: Building2,
    agents: Bot,
    packages: Package,
    payments: CreditCard,
    gateway: SlidersHorizontal,
    finance: ChartNoAxesCombined,
    campaigns: Send,
    wallet: Wallet,
    audit: ClipboardList,
    profile: UserRound,
    logout: LogOut,
    close: X,
    previous: ChevronLeft,
    next: ChevronRight,
    chevronRight: ChevronRight,
    alert: TriangleAlert,
    check: Check,
    view: Eye,
    edit: Pencil,
    delete: Trash2,
    export: Download,
    sort: ArrowUpDown,
    calendar: CalendarDays,
    plus: Plus,
    filter: ListFilter,
    phone: Phone,
    phoneCall: PhoneCall,
    loader: LoaderCircle,
    refresh: RefreshCw,
    queue: Radio,
    pause: Pause,
    play: Play,
    stop: CircleStop,
    users: UsersRound,
    clock: Clock,
    declined: PhoneOff,
    unanswered: PhoneMissed,
};

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
    const IconComponent = icons[name];
    return <IconComponent aria-hidden="true" className={className ? `cf-icon ${className}` : 'cf-icon'} size={size} strokeWidth={1.7}/>;
}

