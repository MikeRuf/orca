import {
  Box,
  Briefcase,
  Building2,
  Cloud,
  Cpu,
  Database,
  FlaskConical,
  Globe,
  HardDrive,
  House,
  Laptop,
  Monitor,
  Rocket,
  Server,
  Shield,
  Terminal,
  type LucideIcon
} from 'lucide-react'
import type { HostHeaderSize, HostIconId } from './host-section-appearance'

export const HOST_ICONS: Record<HostIconId, LucideIcon> = {
  server: Server,
  monitor: Monitor,
  laptop: Laptop,
  home: House,
  building: Building2,
  cloud: Cloud,
  terminal: Terminal,
  database: Database,
  'hard-drive': HardDrive,
  cpu: Cpu,
  globe: Globe,
  box: Box,
  flask: FlaskConical,
  briefcase: Briefcase,
  rocket: Rocket,
  shield: Shield
}

export const HOST_ICON_LABELS: Record<HostIconId, string> = {
  server: 'Server',
  monitor: 'Desktop',
  laptop: 'Laptop',
  home: 'Home',
  building: 'Office',
  cloud: 'Cloud',
  terminal: 'Terminal',
  database: 'Database',
  'hard-drive': 'Drive',
  cpu: 'Machine',
  globe: 'Web',
  box: 'Container',
  flask: 'Lab',
  briefcase: 'Work',
  rocket: 'Production',
  shield: 'Secure'
}

/** Tailwind classes per header size; full class names so the scanner keeps them. */
export const HOST_HEADER_SIZE_CLASSES: Record<
  HostHeaderSize,
  { card: string; label: string; icon: string; detail: string }
> = {
  compact: { card: 'h-8', label: 'text-[12px] leading-4', icon: 'size-3.5', detail: 'text-[10px]' },
  large: { card: 'h-10', label: 'text-[14px] leading-5', icon: 'size-4', detail: 'text-[11px]' },
  'x-large': {
    card: 'h-12',
    label: 'text-[16px] leading-6',
    icon: 'size-[18px]',
    detail: 'text-[12px]'
  }
}
