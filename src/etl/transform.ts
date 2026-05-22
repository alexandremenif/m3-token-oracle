import * as fs from 'fs-extra';
import * as path from 'path';
import { classifySegment, getSuggestedRoles } from './classify_segments';

const RAW_DATA_DIR = path.join(process.cwd(), 'data', 'raw');
const OUTPUT_DIR = path.join(process.cwd(), 'data', 'tokens');
const REPORT_DIR = path.join(process.cwd(), 'data', 'reports');

const unrecognizedSegments = new Map<string, { paths: string[], suggestions: string[] }>();

/**
 * M3 Modular Token Transformer (Strict Namespace Rule)
 * Foundations: md.ref.*
 * Themes: md.sys.*
 * Components: md.comp.*
 */

function floatToHex(f: number): string {
  return Math.round(f * 255).toString(16).padStart(2, '0').toUpperCase();
}

function colorToHex(color: any): string {
  if (!color) return '#000000';
  const hex = `${floatToHex(color.red || 0)}${floatToHex(color.green || 0)}${floatToHex(color.blue || 0)}`;
  return `#${hex}`;
}

function resolveValue(value: any): any {
  if (!value) return undefined;
  if (value.tokenName) {
    return `{${value.tokenName}}`;
  }
  if (value.color) {
    return colorToHex(value.color);
  }
  if (value.length) {
    return `${value.length.value}px`;
  }
  if (value.fontSize) {
    return `${value.fontSize.value}px`;
  }
  if (value.lineHeight) {
    return `${value.lineHeight.value}px`;
  }
  if (value.fontTracking) {
    return `${value.fontTracking.value}px`;
  }
  if (value.elevation) {
    return `${value.elevation.value}px`;
  }
  if (value.shape) {
    const size = value.shape.defaultSize?.value ?? 0;
    return `${size}px`;
  }
  if (value.fontWeight !== undefined) {
    return value.fontWeight;
  }
  if (value.fontNames?.values?.length > 0) {
    return value.fontNames.values[0];
  }
  if (value.opacity !== undefined) {
    return value.opacity.value;
  }
  if (value.duration !== undefined) {
    return `${value.duration.value}ms`;
  }
  if (value.numeric !== undefined) {
    return value.numeric.value;
  }
  if (value.axisValue !== undefined) {
    return value.axisValue.value;
  }
  if (value.type && typeof value.type === 'object') {
    const typography: any = {};
    if (value.type.fontNameTokenName) typography.fontFamily = `{${value.type.fontNameTokenName}}`;
    if (value.type.fontWeightTokenName) typography.fontWeight = `{${value.type.fontWeightTokenName}}`;
    if (value.type.fontSizeTokenName) typography.fontSize = `{${value.type.fontSizeTokenName}}`;
    if (value.type.lineHeightTokenName) typography.lineHeight = `{${value.type.lineHeightTokenName}}`;
    if (value.type.fontTrackingTokenName) typography.letterSpacing = `{${value.type.fontTrackingTokenName}}`;
    if (Object.keys(typography).length > 0) return typography;
  }
  if (value.undefined) return undefined;
  return value.value ?? value;
}

function mapType(rawType: string, resolvedValue: any): string {
  if (rawType === 'TYPOGRAPHY' && typeof resolvedValue === 'object') return 'typography';
  switch (rawType) {
    case 'COLOR': return 'color';
    case 'FONT_NAMES': return 'fontFamily';
    case 'FONT_WEIGHT': return 'fontWeight';
    case 'FONT_SIZE':
    case 'LINE_HEIGHT':
    case 'FONT_TRACKING':
    case 'LENGTH':
    case 'ELEVATION':
    case 'SHAPE': return 'dimension';
    case 'DURATION': return 'duration';
    case 'OPACITY':
    case 'NUMERIC':
    case 'AXIS_VALUE': return 'number';
    default: return 'other';
  }
}

function slugify(name: string): string {
  return name.toLowerCase()
    .replace(/\[.*\]/g, '')
    .replace(/\(.*\)/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
}

function nestToken(obj: any, tokenName: string, value: any, type: string, description?: string, groupMetadata?: Map<string, string>, deprecatedMetadata?: Map<string, boolean | string>) {
  const parts = tokenName.split('.');
  let current = obj;
  let currentPath = '';
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    currentPath = currentPath ? `${currentPath}.${part}` : part;

    if (i === parts.length - 1) {
      current[part] = {
        $value: value, 
        $type: type,
        ...(description ? { $description: description } : {})
      };
      
      const deprecated = deprecatedMetadata?.get(currentPath);
      if (deprecated !== undefined) {
        current[part].$deprecated = deprecated;
      }

      // Inject Role on Leaf for semantic values (Category Values)
      const classification = classifySegment(part, i, parts);
      if (classification && typeof classification === 'object' && ['shape', 'size', 'color'].includes(classification.role)) {
        current[part].$extensions = { role: classification.role };
      }
    } else {
      if (!current[part]) current[part] = {};
      
      // Inject Role Extension
      const classification = classifySegment(part, i, parts);
      if (classification) {
        if (classification.role !== 'ignored') {
          if (!current[part].$extensions) current[part].$extensions = {};
          if (typeof classification === 'string') {
            current[part].$extensions.role = classification;
          } else {
            Object.assign(current[part].$extensions, classification);
          }
        }
      } else if (parts[0] === 'md' && parts[1] === 'comp' && i > 1 && part !== 'md' && part !== 'comp') {
        // Track unrecognized non-leaf segments in md.comp (ignoring md and comp themselves)
        if (!unrecognizedSegments.has(part)) {
          unrecognizedSegments.set(part, { 
            paths: [], 
            suggestions: getSuggestedRoles(part, i, parts) 
          });
        }
        const entry = unrecognizedSegments.get(part)!;
        if (!entry.paths.includes(currentPath)) {
          entry.paths.push(currentPath);
        }
      }

      if (!current[part].$description) {
        const groupDesc = groupMetadata?.get(currentPath);
        if (groupDesc) {
          current[part].$description = groupDesc;
        }
      }

      if (current[part].$deprecated === undefined) {
        const deprecated = deprecatedMetadata?.get(currentPath);
        if (deprecated !== undefined) {
          current[part].$deprecated = deprecated;
        }
      }

      current = current[part];
    }
  }
}

async function main() {
  const files = (await fs.readdir(RAW_DATA_DIR)).filter(f => f.endsWith('.json'));

  const globalTokens = new Map<string, any>();
  const globalValues = new Map<string, any[]>();
  const globalGroupMetadata = new Map<string, string>();
  const globalDeprecatedMetadata = new Map<string, boolean | string>();
  const lightTagIds = new Set<string>();
  const darkTagIds = new Set<string>();

  console.log(`[Pass 1] Collecting global tokens from ${files.length} files...`);

  for (const file of files) {
    const data = await fs.readJson(path.join(RAW_DATA_DIR, file));
    const system = data.system;
    if (!system) continue;

    // Collect tags
    (system.tags || []).forEach((t: any) => {
      if (t.tagName === 'light') lightTagIds.add(t.name);
      if (t.tagName === 'dark') darkTagIds.add(t.name);
    });

    // Map displayGroups by ID
    const dgMap = new Map<string, any>();
    const collectDGs = (groups: any[]) => {
      groups.forEach(dg => dgMap.set(dg.name, dg));
    };
    collectDGs(system.displayGroups || []);
    (system.tokenSets || []).forEach((ts: any) => {
      collectDGs(ts.displayGroups || []);
      if (ts.description || ts.displayName) {
        globalGroupMetadata.set(ts.tokenSetName, ts.description || ts.displayName);
      }
      
      // Check for deprecated token sets
      if (ts.displayName?.toLowerCase().includes('deprecated') || ts.description?.toLowerCase().includes('deprecated')) {
        globalDeprecatedMetadata.set(ts.tokenSetName, ts.description || true);
      }
    });

    // Trace token hierarchies for group descriptions and deprecations
    (system.tokens || []).forEach((t: any) => {
      globalTokens.set(t.tokenName, t);
      
      if (t.deprecationMessage?.message) {
        globalDeprecatedMetadata.set(t.tokenName, t.deprecationMessage.message);
      }

      let currentDgId = t.displayGroup;
      const parts = t.tokenName.split('.');
      let partIdx = parts.length - 2; // Start from parent segment

      while (currentDgId && partIdx >= 0) {
        const dg = dgMap.get(currentDgId);
        if (!dg) break;

        const pathPrefix = parts.slice(0, partIdx + 1).join('.');
        const segment = parts[partIdx];
        const slug = slugify(dg.displayName);
        
        // Match segment to displayGroup (with common variations)
        const isMatch = slug === segment || 
                       (slug === 'focused' && segment === 'focus') || 
                       (slug === 'hovered' && segment === 'hover') ||
                       (slug === 'pressed' && segment === 'ripple'); // Sometimes it's .ripple instead of .pressed
        
        if (isMatch) {
          const desc = dg.description || dg.displayName;
          if (desc && !globalGroupMetadata.has(pathPrefix)) {
            globalGroupMetadata.set(pathPrefix, desc);
          }
          
          if (dg.displayName.includes('[Deprecated]')) {
            globalDeprecatedMetadata.set(pathPrefix, true);
          }

          currentDgId = dg.parentGroup;
          partIdx--;
        } else {
          // If segment doesn't match, try previous segment (some groups might be skipped in name)
          partIdx--;
        }
      }
    });

    // Collect values
    (system.values || []).forEach((v: any) => {
      const tokenId = v.name.split('/values/')[0];
      if (!globalValues.has(tokenId)) globalValues.set(tokenId, []);
      globalValues.get(tokenId)!.push(v);
    });
  }

  // Organize Foundations and Themes
  const foundations: any = { palette: {}, typography: {}, dimensions: {}, shape: {}, elevation: {}, motion: {} };
  const themeLight: any = {};
  const themeDark: any = {};

  console.log('[Processing] Organizing Foundations and Themes...');

  for (const [tokenName, token] of globalTokens.entries()) {
    const tokenValues = globalValues.get(token.name) || [];
    if (tokenValues.length === 0) continue;

    const findBestValue = (themeTagIds: Set<string>) => {
      let val = tokenValues.find(v => v.contextTags?.some((tag: string) => themeTagIds.has(tag)));
      if (!val) val = tokenValues.find(v => !v.contextTags || v.contextTags.length === 0);
      if (!val) val = tokenValues[0];
      return val;
    };

    const lightValueRaw = findBestValue(lightTagIds);
    const darkValueRaw = findBestValue(darkTagIds);

    const lightValue = resolveValue(lightValueRaw);
    const darkValue = resolveValue(darkValueRaw);
    const type = mapType(token.tokenValueType, lightValue);
    const description = token.description || token.displayName;

    if (tokenName.startsWith('md.ref.')) {
      let target = foundations.palette; // Default
      if (tokenName.includes('.palette.')) target = foundations.palette;
      else if (tokenName.includes('.typeface.')) target = foundations.typography;
      else if (token.tokenValueType === 'SHAPE') target = foundations.shape;
      else if (token.tokenValueType === 'ELEVATION') target = foundations.elevation;
      else if (token.tokenValueType === 'DURATION') target = foundations.motion;
      else if (token.tokenValueType === 'LENGTH') target = foundations.dimensions;

      nestToken(target, tokenName, lightValue, type, description, globalGroupMetadata, globalDeprecatedMetadata);
    } else if (tokenName.startsWith('md.sys.')) {
      nestToken(themeLight, tokenName, lightValue, type, description, globalGroupMetadata, globalDeprecatedMetadata);
      nestToken(themeDark, tokenName, darkValue, type, description, globalGroupMetadata, globalDeprecatedMetadata);
    }
  }

  // Pass 2: Components
  console.log('[Pass 2] Generating component files...');
  await fs.ensureDir(path.join(OUTPUT_DIR, 'components'));
  await fs.ensureDir(path.join(OUTPUT_DIR, 'foundations'));
  await fs.ensureDir(path.join(OUTPUT_DIR, 'themes'));

  // Clean up existing tokens
  await fs.emptyDir(path.join(OUTPUT_DIR, 'components'));
  await fs.emptyDir(path.join(OUTPUT_DIR, 'foundations'));
  await fs.emptyDir(path.join(OUTPUT_DIR, 'themes'));

  // Write Foundations
  for (const [key, data] of Object.entries(foundations)) {
    if (Object.keys(data as object).length > 0) {
      await fs.writeJson(path.join(OUTPUT_DIR, 'foundations', `${key}.tokens.json`), data, { spaces: 2 });
    }
  }

  // Write Themes
  await fs.writeJson(path.join(OUTPUT_DIR, 'themes', 'light.tokens.json'), themeLight, { spaces: 2 });
  await fs.writeJson(path.join(OUTPUT_DIR, 'themes', 'dark.tokens.json'), themeDark, { spaces: 2 });

  for (const file of files) {
    const data = await fs.readJson(path.join(RAW_DATA_DIR, file));
    const system = data.system;
    if (!system) continue;

    const componentName = file.replace('.json', '');
    const componentTokens: any = {};
    let count = 0;

    (system.tokens || []).forEach((t: any) => {
      if (t.tokenName.startsWith('md.comp.')) {
        const tokenValues = globalValues.get(t.name) || [];
        if (tokenValues.length > 0) {
          let valRaw = tokenValues.find(v => v.contextTags?.some((tag: string) => lightTagIds.has(tag)));
          if (!valRaw) valRaw = tokenValues.find(v => !v.contextTags || v.contextTags.length === 0);
          if (!valRaw) valRaw = tokenValues[0];

          const val = resolveValue(valRaw);
          const type = mapType(t.tokenValueType, val);
          const description = t.description || t.displayName;
          if (val !== undefined) {
            nestToken(componentTokens, t.tokenName, val, type, description, globalGroupMetadata, globalDeprecatedMetadata);
            count++;
          }
        }
      }
    });

    if (count > 0) {
      await fs.writeJson(path.join(OUTPUT_DIR, 'components', `${componentName}.tokens.json`), componentTokens, { spaces: 2 });
      console.log(`[Component] ${componentName} (${count} tokens)`);
    }
  }

  // Write Unrecognized Segments Report
  if (unrecognizedSegments.size > 0) {
    await fs.ensureDir(REPORT_DIR);
    const report: any = {};
    for (const [segment, data] of unrecognizedSegments.entries()) {
      report[segment] = {
        warning: `Unrecognized segment '${segment}' found in ${data.paths.length} paths.`,
        suggestions: data.suggestions,
        examplePaths: data.paths.slice(0, 5) // Limit to 5 examples
      };
    }
    await fs.writeJson(path.join(REPORT_DIR, 'unrecognized_segments.json'), report, { spaces: 2 });
    console.warn(`[Warning] ${unrecognizedSegments.size} unrecognized segments found. See data/reports/unrecognized_segments.json`);
  }

  console.log('[Done] Modular transformation complete.');
}

main().catch(console.error);
