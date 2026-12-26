/**
 * Preload attached to every tab. It only exposes the internal API on aether:// pages,
 * so ordinary websites get nothing at all. The main process re-checks the sender URL
 * on every call, this check only keeps the API out of reach in the first place.
 */
import { HUD_CHANNELS, HUD_EVENTS, INTERNAL_CHANNELS, INTERNAL_EVENTS, PANEL_CHANNELS, PANEL_EVENTS, SCREEN_CHANNELS, SCREEN_EVENTS } from '@shared/ipc';
import { bridgeKindFor } from '@shared/url';
import { exposeBridge } from './bridge';

// The preload runs in a sandboxed renderer; only the two DOM properties used here are declared.
const page = globalThis as unknown as { location: { href: string }; top: unknown };

// The error page and the JSON viewer show untrusted text and get no bridge at all; the
// extensions panel reuses this preload with fewer channels.
const kind = page.top === page ? bridgeKindFor(page.location.href) : null;
if (kind === 'panel') exposeBridge('aether', PANEL_CHANNELS, PANEL_EVENTS);
else if (kind === 'hud') exposeBridge('aether', HUD_CHANNELS, HUD_EVENTS);
else if (kind === 'screen') exposeBridge('aether', SCREEN_CHANNELS, SCREEN_EVENTS);
else if (kind === 'internal') exposeBridge('aether', INTERNAL_CHANNELS, INTERNAL_EVENTS);
