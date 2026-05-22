/**
 * Deterministic M3 Token Segment Classifier
 */

export type TokenRole = 
  | 'component' 
  | 'option' 
  | 'state' 
  | 'anatomy' 
  | 'size' 
  | 'color' 
  | 'shape' 
  | 'adaptive'
  | 'ignored';

export interface ClassificationResult {
  role: TokenRole;
  condition?: Record<string, string>;
  aliases?: string[];
}

export const STATES = new Set([
  'focus', 'focused', 'hover', 'hovered', 'pressed', 'ripple', 
  'disabled', 'dragged', 'selected', 'unselected', 'activated', 
  'active', 'checked', 'unchecked', 'error', 'opened', 'closed', 'enabled',
  'activated', 'in-range', 'inactive', 'populated', 'first-child', 'last-child', 
  'on-scroll', 'expanded', 'collapsed', 'indeterminate'
]);

export const ANATOMY = new Set([
  'container', 'icon', 'label-text', 'supporting-text', 'active-indicator', 
  'track', 'handle', 'outline', 'divider', 'state-layer', 'indicator', 
  'item', 'list-item', 'thumb', 'mark', 'tick-mark', 'tooltip', 
  'scrim', 'header', 'footer', 'content', 'leading-icon', 'trailing-icon',
  'background', 'surface', 'badge', 'headline', 'subhead', 'body', 'label', 
  'supporting', 'leading', 'trailing', 'focus-indicator', 'avatar', 'subtitle', 
  'title', 'drag-handle', 'inner-corner', 'width', 'motion', 'spring', 
  'corner-size', 'menu-item', 'close-button', 'date', 'today', 
  'overline', 'trailing-supporting-text', 'surface-tint-layer', 'menu',
  'leading-avatar', 'leading-image', 'leading-video', 'trailing-container',
  'drag-handle', 'drop-zone', 'multiplier', 'dampening', 'stiffness',
  'centered', 'search', 'menu-button', 'outside-month', 'range-selection', 
  'year-selection', 'year', 'month', 'weekdays', 'action', 'action-bar', 
  'icon-button', 'leading-avatar-label', 'section-label-text', 
  'cascading-menu-indicator', 'large-badge', 'large-badge-label', 
  'stop-indicator', 'wave', 'input-text', 'results', 'icon-label', 
  'full-screen', 'bar', 'bar-results', 'trailing-actions', 'no-actions', 
  'outer-corner', 'stop', 'value-indicator', 'handle-container', 'track-container',
  'trailing-button', 'leading-button', 'text-field', 'caret', 'placeholder', 
  'suffix', 'prefix', 'clock-dial', 'selector', 'center', 'period-selector', 
  'time-selector', 'separator', 'time-input-field', 'button', 'fab'
]);

export const SIZES = new Set([
  'xsmall', 'small', 'medium', 'large', 'xlarge', 'narrow', 'wide', 
  'compact', 'comfortable', 'sparse', 'short', 'full-width', 'thick'
]);

export const COLORS = new Set([
  'filled', 'outlined', 'elevated', 'tonal', 'standard', 'modal', 'flat', 
  'lowered', 'toggle', 'primary', 'secondary', 'tertiary', 'vibrant', 'branded',
  'primary-container', 'secondary-container', 'tertiary-container', 
  'medium-flexible', 'large-flexible', 'bottom', 'connected', 'text', 
  'contained', 'horizontal', 'vertical', 'group', 'inactive', 'active',
  'two-line', 'three-line', 'one-line', 'reveal', 'reorder', 'expand', 
  'segmented', 'expressive', 'linear', 'circular', 'four-color', 'one', 'two', 
  'three', 'four', 'side', 'detached', 'default', 'floating'
]);

export const SHAPES = new Set([
  'round', 'square', 'circle', 'pill', 'sharp'
]);

export const ADAPTIVE = new Set([
  'no-label', '24h-vertical', 'compact', 'docked', 'minimized'
]);

/**
 * Deterministically classifies a token path segment.
 */
export function classifySegment(part: string, index: number, parts: string[]): ClassificationResult | null {
  const root = parts[0];
  const namespace = parts[1];
  const component = parts[2];

  if (root !== 'md' || namespace !== 'comp') return null;

  // Rule 1: Recursive Typo, Placeholder, or Primitive Skip
  // Primitives like 'color', 'size', 'shape' are attribute names, not semantic roles.
  const isPrimitive = ['color', 'size', 'shape', 'ignore', 'type', 'weight', 'font'].includes(part);
  if (index > 2 && (part === component || isPrimitive)) {
    return { role: 'ignored' };
  }

  // Rule 2: Component is always at index 2
  if (index === 2) return { role: 'component' };

  // Rule 3: Options follow the with-* pattern
  if (part.startsWith('with-')) return { role: 'option' };

  // Rule 4: Context-Aware Special Mappings
  if (part === 'icon-only' && component === 'menus') {
    return { 
      role: 'option', 
      aliases: ['with-leading-icon', 'with-trailing-icon'] 
    };
  }

  if (part === 'no-label' && component === 'navigation-rail') {
    return { 
      role: 'adaptive', 
      condition: { viewport: 'compact' } 
    };
  }

  if (part === '24h-vertical' && component === 'time-picker') {
    return { 
      role: 'adaptive', 
      condition: { orientation: 'landscape' } 
    };
  }

  // Rule 5: Registry matching (for semantic variants)
  if (SHAPES.has(part)) return { role: 'shape' };
  if (SIZES.has(part)) return { role: 'size' };
  if (COLORS.has(part)) return { role: 'color' };
  if (STATES.has(part)) return { role: 'state' };
  if (ADAPTIVE.has(part)) return { role: 'adaptive' };
  if (ANATOMY.has(part)) return { role: 'anatomy' };

  return null;
}

/**
 * Provides suggested roles for an unrecognized segment based on its position and patterns.
 */
export function getSuggestedRoles(part: string, index: number, parts: string[]): TokenRole[] {
    const suggestions: TokenRole[] = [];
    
    if (index === 2) {
        suggestions.push('component');
    } else if (index === 3) {
        suggestions.push('color', 'size');
    } else {
        suggestions.push('anatomy', 'state', 'option', 'adaptive');
    }
    
    return suggestions;
}
