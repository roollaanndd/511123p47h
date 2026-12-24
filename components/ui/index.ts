// ─── SurePath UI Library — World-Class Component Primitives ──────────────────
//
// Single import surface for the new design system primitives. Each component
// consumes only the v3 design tokens (no inline styles allowed) and meets
// WCAG AA accessibility standards.
//
// Migration guide (existing components → ui/ primitives):
//   - <button className="bg-emerald-500 ...">  →  <Button variant="primary">
//   - <button className="w-8 h-8 ..."><Icon/></button>  →  <IconButton aria-label="...">
//   - <div className="rounded-2xl border ...">  →  <Card>
//   - alert('...')  →  toast.error('...')
//   - window.confirm('...')  →  const ok = await confirm({ ... })
//   - <div className="animate-spin ...">  →  <SkeletonCard />

export { Button, type ButtonProps } from './Button';
export { IconButton, type IconButtonProps } from './IconButton';
export { Card, type CardProps } from './Card';
export { ToastProvider, useToast } from './Toast';
export { ConfirmDialogProvider, useConfirmDialog, usePromptDialog } from './ConfirmDialog';
export { OverlayPortal, OverlayScope, type OverlayPortalProps } from './OverlayPortal';
export { Skeleton, SkeletonCard, SkeletonList, SkeletonText } from './Skeleton';
// EmptyState lived here with a generic grey icon box and never had a single
// call site. The app's actual empty state is `AgentEmpty` in
// components/agent/AgentArt.tsx — already used by the Agent, Operator and
// Insurer portals, and carrying the branded SurePath spot illustration the
// execution brief requires instead of a generic icon. Keeping two would mean
// choosing between them at every call site, so the unused generic one is gone.
// Follow-up: move AgentEmpty and the illustration set into this layer, which
// is a file move rather than a design decision.
//
// v2.21.0: EmptyState is back as the shared, branded version — Pathy the
// mascot instead of a grey icon box. AgentEmpty now renders through it.
export { EmptyState, type EmptyStateProps } from './EmptyState';
export { Mascot, MASCOT_POSES, type MascotPose, type MascotProps } from './Mascot';
export { useHaptic, type HapticPattern } from './useHaptic';
export * from './motion';

// Trust signals — drop into headers at conversion moments
export { OjkBadge, EncryptionBadge, LicensedInsurersBadge, TrustBar } from './TrustBadges';

// Floating WhatsApp button — for marketing pages only
export { FloatingWhatsApp } from './FloatingWhatsApp';

// ── Modern patterns (Livin' / Astro inspired) ───────────────────────────────
// Claymorphism card — soft, rounded, tangible. For hero moments.
export { ClayCard, type ClayCardProps } from './ClayCard';
// Livin'-style circular action grid (4-col, icon + label)
export { CircularActionGrid, type CircularAction, type CircularActionGridProps } from './CircularActionGrid';
// Floating action button — primary CTA above the bottom nav
export { FAB, type FABProps } from './FAB';
// Underline tabs — Livin'/Astro-style horizontal tab navigation
export { UnderlineTabs, type UnderlineTab, type UnderlineTabsProps } from './UnderlineTabs';
// "Sedang Ramai" live badge — pulsing dot + count for social proof
export { LiveBadge, type LiveBadgeProps } from './LiveBadge';
// Customer referral card — "Ajak Teman" with copy + share buttons
export { ReferralCard, type ReferralCardProps } from './ReferralCard';
