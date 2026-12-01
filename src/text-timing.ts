import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import { timingModes, type FrameStyle, type TimingInput, type TimingTrack, type TimingValue } from './model.js';
import { TextDocumentAnnotations } from './text-document-annotations.js';
import { TextExportSizing } from './text-export-size.js';
import { TextMainframe } from './text-mainframe.js';
import { TextPageStyles } from './text-page-style.js';
import { opensClassifierMembers, type SourceMap, type TextCompilation, type TextDiagramInput } from './text-source.js';
import { structuralDisplay } from './text-structural-ends.js';
import { readBinaryValue } from './text-timing-binary.js';
import { readCategoricalValue, type TimingSourceValue } from './text-timing-categorical.js';
import { isTimingCoordinate, TextTimingCoordinates, timingAnchor, timingTrackName, timingTrackReference } from './text-timing-coordinates.js';
import { readTimingHighlight } from './text-timing-highlights.js';
import { readTimingLink } from './text-timing-links.js';
import { addTimingNote, readTimingNote, splitTimingStateCaption } from './text-timing-notes.js';
import { readTimingIntervalPaint, splitTimingValuePaint } from './text-timing-paints.js';
import { readTimingTrackDecorations, timingTrackBackground, timingTrackDecorationsIssue } from './text-timing-track-appearance.js';
import { readUmlEditionDeclaration } from './text-uml-edition.js';
import { timingValueStates } from './timing.js';
import { timingDatePattern } from './timing-time.js';

const modeWords = 'robust|concise|rectangle|binary|analog|clock';
const signalHead = new RegExp('^(?:compact\\s+)?(?:' + modeWords + ')(?:\\s+(?![\\s<.>:\\[-]).*|$)', 'i');
export const timingHeader = /^diagram\s+timing$/i;
const displayToken = /"(?:[^"\\]|\\.)*"/.source;
const aliasToken = timingTrackName;
const decimal = /(?:\d+(?:\.\d+)?|\.\d+)/.source;
const signedDecimal = '[+-]?' + decimal;
const trackDeclaration = new RegExp('^(compact\\s+)?(' + modeWords + ')\\s+(' + displayToken + '|' + aliasToken +
  ')(?:\\s+between\\s+(' + signedDecimal + ')\\s+and\\s+(' + signedDecimal + '))?' +
  '(?:\\s+as\\s+(' + aliasToken + '))?' +
  '(?:\\s+with\\s+period\\s+(' + decimal + ')(?:\\s+pulse\\s+(' + decimal + '))?(?:\\s+offset\\s+(' + signedDecimal + '))?)?$', 'diu');
const clockConfigurationHead = new RegExp('^(?:compact\\s+)?clock\\s+(?:' + displayToken + '|' + aliasToken +
  ')(?:\\s+as\\s+' + aliasToken + ')?\\s+with\\s+(?=period\\b)', 'iu');
const trackTicks = new RegExp('^(' + timingTrackReference + ')\\s+ticks\\s+num\\s+on\\s+multiple\\s+(' + decimal + ')$', 'iu');
const trackHeight = new RegExp('^(' + timingTrackReference + ')\\s+is\\s+(' + decimal + ')\\s+pixels\\s+height$', 'iu');
const assignment = /^(\S+)\s+is(?:\s+(.*))?$/di;
const catalog = new RegExp('^(' + aliasToken + ')\\s+has\\s+(.*)$', 'diu');
const catalogCaption = new RegExp('^(' + displayToken + ')\\s+as\\s+([^\\s,]+)$', 'di');
const trackSelection = new RegExp('^@(' + timingTrackReference + ')$', 'u');
const cursorStatement = new RegExp('^@(\\S+)(?:\\s+as\\s+:(' + timingAnchor + '))?$', 'iu');
const normalizedId = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const nonnegativeDecimal = /^(?:\d+(?:\.\d+)?|\.\d+)$/;
const analogDecimal = new RegExp('^' + signedDecimal + '$');
const timingScale = /^scale\s+(\d+(?:\.\d+)?)\s+as\s+(\d+(?:\.\d+)?)\s+pixels$/i;
const dateFormat = new RegExp('^use\\s+date\\s+format\\s+(' + displayToken + ')$', 'i');
const trackDecorations = (value: string) => signalHead.test(value) && (value.includes('#') || value.includes('<<'))
  ? readTimingTrackDecorations(value) : undefined;

export function timingFamily(lines: readonly string[], statement = signalHead): boolean {
  let members = false;
  for (const raw of lines) {
    const value = raw.trim();
    if (members) {
      if (value === '}') members = false;
      continue;
    }
    if (opensClassifierMembers(value)) members = true;
    else if (statement.test(value)) return true;
  }
  return false;
}

/** PlantUML Timing “Declaring element or participant” uses the same
 * rectangle keyword as Deployment. A companion track, a time cursor or
 * an assignment to a declared track supplies Timing context.
 * https://plantuml.com/timing-diagram
 * https://plantuml.com/deployment-diagram */
export function timingRectangleContext(lines: readonly string[]): boolean {
  const statements = lines.map(line => line.trim());
  const tracks = new Set<string>();
  for (const value of statements) {
    const declaration = trackDeclaration.exec(trackDecorations(value)?.statement ?? value);
    if (!declaration) continue;
    const [, compact, mode, name, , , alias] = declaration;
    if (compact || mode!.toLowerCase() !== 'rectangle') return true;
    tracks.add(alias ?? name!);
  }
  return statements.some(value => {
    const reference = assignment.exec(value)?.[1] ?? trackSelection.exec(value)?.[1] ?? catalog.exec(value)?.[1];
    if (reference && tracks.has(reference)) return true;
    const time = cursorStatement.exec(value)?.[1];
    return time !== undefined && (isTimingCoordinate(time) || /^[+-]?\d/.test(time));
  });
}

type TimingText = Extract<TextDiagramInput, { type: 'timing' }>;
type Change = NonNullable<TimingInput['tracks'][number]['changes']>[number];
type ParsedTrack = TimingInput['tracks'][number] & { states: string[]; changes: Change[] };
type Display = ReturnType<typeof structuralDisplay>;
interface TrackDraft {
  track: ParsedTrack;
  path: string;
  orderedCatalog: boolean;
  captions: Map<string, Display>;
  changes: Map<number, { value: TimingValue; style?: FrameStyle; at: SourceLocation }>;
  initialOrigin?: SourceLocation;
}

/** Independent reader for PlantUML Timing, “Declaring element or participant”
 * and “Negative time value”. Source cursors resolve to coordinates before the
 * renderer or the canonical API sees the track. https://plantuml.com/timing-diagram */
export function compileTiming(lines: readonly string[], timeZone?: string): TextCompilation {
  const tracks = new Map<string, TrackDraft>();
  const input: TimingText = { version: 1, type: 'timing', duration: 0, tracks: [], constraints: [] };
  const map: SourceMap = { $: { line: 1, column: 1 } };
  const warnings: Diagnostic[] = [];
  const sizing = new TextExportSizing(lines, map);
  const pageStyles = new TextPageStyles(lines, map, { timing: true });
  const annotations = new TextDocumentAnnotations(lines, map);
  const mainframe = new TextMainframe(lines, map);
  const coordinates = new TextTimingCoordinates(warnings);
  let selected: string | undefined;
  let authoredDuration: number | undefined;
  let calendarPattern: string | undefined;
  let nextIndex = 0;

  for (const [index, raw] of lines.entries()) {
    if (index < nextIndex) continue;
    const value = raw.trim();
    if (!value || value.startsWith("'") || /^@(?:start|end)uml$/i.test(value)) continue;
    const at = { line: index + 1, column: raw.length - raw.trimStart().length + 1 };
    const fail = (message: string, hint: string, code = 'text-syntax', location = at) =>
      failure(withSourceContext({ severity: 'error', code, path: '$', location, message, hint }, lines));
    const uml = readUmlEditionDeclaration(value, at, lines, map);
    if (uml) {
      if ('diagnostic' in uml) return failure(uml.diagnostic);
      input.umlVersion = uml.edition;
      continue;
    }
    if (sizing.read(value, at)) continue;
    const styleEnd = pageStyles.readBlock(index, at);
    if (styleEnd !== undefined) {
      if (pageStyles.error) return failure(...pageStyles.diagnostics, pageStyles.error);
      nextIndex = styleEnd + 1;
      continue;
    }
    if (pageStyles.readTheme(value, at) || pageStyles.read(value, at)) {
      if (pageStyles.error) return failure(pageStyles.error);
      continue;
    }
    const annotationEnd = annotations.read(index, at);
    if (annotationEnd !== undefined) {
      if (annotations.error) return failure(annotations.error);
      nextIndex = annotationEnd + 1;
      continue;
    }
    if (mainframe.read(value, at)) {
      if (mainframe.error) return failure(mainframe.error);
      continue;
    }
    if (timingHeader.test(value)) {
      if (map.type) return fail('Duplicate type declaration.', 'Keep one diagram timing declaration.');
      map.type = at;
      continue;
    }
    const ruler = /^(hide|manual)\s+time-axis$/i.exec(value)?.[1]?.toLowerCase();
    if (ruler) {
      input.timeAxis = ruler === 'hide' ? 'hidden' : 'manual';
      if (ruler === 'manual') map.timeAxis = at;
      continue;
    }
    if (/^mode\s+compact$/i.test(value)) {
      input.compact = true;
      continue;
    }
    const scale = timingScale.exec(value);
    if (scale) {
      if (input.scale) return fail('Duplicate scale declaration.', 'Keep a single Timing units-to-pixels scale.');
      // PlantUML Timing, “Setting scale”, maps time intervals to plot pixels.
      // The common export scaler still applies to the completed sheet.
      // https://plantuml.com/timing-diagram#setting-scale
      input.scale = { units: Number(scale[1]), pixels: Number(scale[2]) };
      map.scale = at;
      continue;
    }
    const format = dateFormat.exec(value);
    if (format) {
      calendarPattern = format[1]!.slice(1, -1).replace(/\\(["\\])/g, '$1');
      try {
        timingDatePattern(calendarPattern);
      } catch (error) {
        return fail((error as Error).message, 'Use documented date-format letters. Quote literal words with single quotes.');
      }
      map.timeFormat = at;
      continue;
    }
    const field = /^(duration|unit)\s+(.*)$/d.exec(value);
    if (field) {
      const key = field[1]!;
      if (map[key] && (key !== 'duration' || authoredDuration !== undefined))
        return fail('Duplicate ' + key + ' declaration.', 'Keep one declaration for this field.');
      const body = field[2]!;
      if (key === 'duration') {
        if (!nonnegativeDecimal.test(body) || !Number.isFinite(Number(body)))
          return fail('Duration must be an absolute numeric span.', 'Write a finite nonnegative duration.', 'text-syntax', offset(at, field, 2));
        authoredDuration = Number(body);
      } else {
        input.unit = structuralDisplay(body, offset(at, field, 2)).text;
      }
      map[key] = at;
      continue;
    }

    const decorations = trackDecorations(value);
    const declaration = trackDeclaration.exec(decorations?.statement ?? value);
    if (declaration) {
      const [, compact, rawMode, name, minimum, maximum, alias, clockPeriod, pulse, phase] = declaration;
      const mode = rawMode!.toLowerCase() as TimingTrack['mode'];
      if (!timingModes.includes(mode))
        return fail('This Timing signal mode is not implemented.', 'Use a categorical, binary, clock or analog track.', 'text-unsupported');
      const issue = decorations && timingTrackDecorationsIssue(decorations, mode);
      if (issue) return fail(issue.message, issue.hint, 'text-syntax', { ...at, column: at.column + issue.column });
      const quoted = name!.startsWith('"');
      if (quoted && !alias) return fail('Quoted timing tracks require an alias.', 'Write robust "Display name" as trackId.');
      const analog = mode === 'analog';
      if (alias && !quoted && !analog)
        return fail('A timing display name before as must be quoted.', 'Quote the display name.', 'text-syntax', offset(at, declaration, 3));
      const id = alias ?? name!;
      if (tracks.has(id)) return fail('Duplicate track "' + id + '".', 'Use a distinct track ID.');
      const path = 'tracks.' + tracks.size;
      const caption = quoted ? structuralDisplay(name!, offset(at, declaration, 3), true) : undefined;
      const digital = mode === 'binary' || mode === 'clock';
      const track: ParsedTrack = { id, mode, states: digital ? ['low', 'high'] : [],
        initial: digital ? 'low' : { kind: 'hidden' }, changes: [],
        ...(compact && { compact: true }) };
      if (caption || !analog || alias) track.label = caption?.text ?? (analog ? name! : '');
      map[path] = map[path + '.mode'] = at;
      map[path + '.id'] = offset(at, declaration, alias ? 6 : 3);
      if (decorations) {
        const [firstQualifier, ...additional] = decorations.qualifiers;
        for (const qualifier of additional) warnings.push({
          severity: 'warning', code: 'timing-class-ignored', path: path + '.styleClasses',
          location: { ...at, column: at.column + qualifier.column },
          message: 'Only the first timing signal class qualifier selects native styles.',
          hint: 'Use a single class on a timing source declaration.',
        });
        if (firstQualifier) {
          const location = { ...at, column: at.column + firstQualifier.column };
          if (firstQualifier.text) {
            track.styleClasses = [firstQualifier.text];
            map[path + '.styleClasses.0'] = map[path + '.styleClasses'] = location;
          } else warnings.push({
            severity: 'warning', code: 'timing-class-ignored', path: path + '.styleClasses', location,
            message: 'An empty signal class has no presentation effect.',
            hint: 'Use a nonempty style class or omit the qualifier.',
          });
        }
        const paint = decorations.paints[0];
        if (paint) {
          const background = timingTrackBackground(paint, at);
          if ('code' in background) return fail(background.message, background.hint, background.code, background.location);
          track.style = { background: background.paint };
          map[path + '.style.background'] = { ...at, column: at.column + paint.column };
        }
      }
      if (caption) mapDisplay(map, path + '.label', caption);
      if (minimum !== undefined) {
        // PlantUML Timing, “Scaling analog signal”. The ordinate range
        // describes values, independently of units on the time ruler.
        // https://plantuml.com/timing-diagram#scaling-analog-signal
        track.range = { min: Number(minimum), max: Number(maximum) };
        map[path + '.range'] = at;
      }
      if (clockPeriod !== undefined) {
        const values = [[clockPeriod, 7], [pulse, 8], [phase, 9]] as const;
        for (const [rawValue, group] of values) {
          if (rawValue !== undefined && !Number.isFinite(Number(rawValue))) {
            const field = group === 7 ? 'period' : group === 8 ? 'pulse' : 'offset';
            return fail('Clock ' + field + ' must be finite.', 'Use a representable finite clock parameter.', 'text-syntax', offset(at, declaration, group));
          }
        }
        const period = Number(clockPeriod);
        const phaseOffset = Number(phase ?? 0);
        const pulseWidth = pulse === undefined ? undefined : Number(pulse) || period / 2;
        track.clock = { period, ...(pulseWidth !== undefined && { pulse: pulseWidth }),
          ...(phase !== undefined && { offset: phaseOffset }), startsAt: phaseOffset, view: 'cycles' };
        map[path + '.clock'] = at;
        if (mode === 'clock') coordinates.declareClock(id, period, at);
        if (mode === 'clock' && pulse !== undefined && Number(pulse) === 0 && period > 0)
          warnings.push({ severity: 'warning', code: 'timing-clock-pulse-default', path: path + '.clock.pulse', location: at,
            message: 'A zero source pulse uses the default half-period pulse.',
            hint: 'Use canonical JSON with periodic pulse 0 for a constant low signal.' });
        if (phaseOffset < 0) warnings.push({ severity: 'warning', code: 'timing-clock-offset-extension', path: path + '.clock.offset', location: at,
          message: 'Negative source clock offsets are an Inkstick extension. PlantUML clock source expects a nonnegative offset.',
          hint: 'Use a nonnegative offset for shared source syntax.' });
      }
      if (id.includes('-')) warnings.push({ severity: 'warning', code: 'timing-id-extension', path: path + '.id', location: at,
        message: 'Hyphenated timing identifiers are an Inkstick source extension.', hint: 'Use an underscore for shared native syntax.' });
      if (analog && !quoted) warnings.push({ severity: 'warning', code: 'timing-analog-declaration-extension', path, location: at,
        message: 'A bare analog display name is an Inkstick source extension.', hint: 'Write analog "Display name" as trackId for shared native syntax.' });
      tracks.set(id, { track, path, orderedCatalog: false, captions: new Map(), changes: new Map() });
      if (!digital && !analog) selected = id;
      continue;
    }
    const ticks = trackTicks.exec(value);
    const sizingTrack = ticks ?? trackHeight.exec(value);
    if (sizingTrack) {
      const draft = tracks.get(sizingTrack[1]!);
      if (!draft) return fail(unknownTrack(sizingTrack[1]!), trackHint);
      const key = ticks ? 'ticks' : 'height';
      draft.track[key] = Number(sizingTrack[2]);
      map[draft.path + '.' + key] = at;
      continue;
    }
    const clockHead = clockConfigurationHead.exec(value);
    if (clockHead) {
      const configAt = clockHead[0].length;
      const fields = value.slice(configAt).matchAll(/\b(period|pulse|offset)\b(?:\s+(\S+))?/gi);
      for (const field of fields) {
        const numeric = field[1]!.toLowerCase() === 'offset' ? analogDecimal : nonnegativeDecimal;
        if (!numeric.test(field[2] ?? '')) return fail('Clock ' + field[1] + ' requires a numeric value.',
          'Write with period 8 pulse 3 offset 2.', 'text-syntax',
          { ...at, column: at.column + configAt + field.index + field[0].length - (field[2]?.length ?? 0) });
      }
    }
    const states = catalog.exec(value);
    if (states) {
      const draft = tracks.get(states[1]!);
      if (!draft) return fail(unknownTrack(states[1]!), trackHint);
      if (draft.track.mode !== 'robust')
        return fail('Explicit state catalogs apply to robust tracks.', 'Write the values directly on a concise or rectangle track.', 'text-unsupported');
      const caption = catalogCaption.exec(states[2]!);
      const names = caption ? [caption[2]!] : states[2]!.split(',').map(name => name.trim());
      if (names.some(name => !name)) return fail('State catalogs need nonempty names.', 'Separate state names with commas.');
      draft.orderedCatalog = true;
      for (const name of names) {
        if (!draft.track.states.includes(name)) draft.track.states.push(name);
      }
      if (caption) {
        const captionAt = offset(offset(at, states, 2), caption, 1);
        const label = structuralDisplay(caption[1]!, captionAt, true);
        const labels = draft.track.stateLabels ??= Object.create(null) as Record<string, string>;
        labels[caption[2]!] = label.text;
        mapDisplay(map, draft.path + '.stateLabels.' + caption[2]!, label);
      }
      continue;
    }

    const link = readTimingLink(value, at, coordinates, selected, name => tracks.has(name), input, map);
    if (link === 'handled') continue;
    if (link) return fail(link.message, link.hint, link.code, { ...at, column: at.column + link.index });
    const marked = readTimingHighlight(value, at, coordinates, map, input.highlights?.length ?? 0);
    if (marked) {
      if ('message' in marked) return fail(marked.message, marked.hint, marked.code, marked.location);
      (input.highlights ??= []).push(marked.highlight);
      warnings.push(...marked.diagnostics);
      continue;
    }
    const note = readTimingNote(lines, index, value, at, coordinates.cursor ?? 0, name => tracks.get(name)?.track.mode);
    if (note) {
      const classPath = `notes.${input.notes?.length ?? 0}.styleClasses.0`;
      if (note.classAt) map[classPath] = note.classAt;
      if ('message' in note) {
        const rejected = fail(note.message, note.hint, 'text-syntax', { ...at, column: note.column });
        if (note.classAt) rejected.sourceMap = map;
        return rejected;
      }
      const path = addTimingNote(input.notes ??= [], map, note.note, at, note.rows);
      for (const warning of note.warnings)
        warnings.push({ ...warning, path: warning.code === 'timing-class-ignored' ? path + '.styleClasses' : path });
      coordinates.observe(note.note.at, at);
      nextIndex = note.next;
      continue;
    }

    const selection = trackSelection.exec(value);
    if (selection) {
      if (!tracks.has(selection[1]!)) return fail(unknownTrack(selection[1]!), trackHint);
      selected = selection[1];
      continue;
    }
    if (value.startsWith('@')) {
      const statement = cursorStatement.exec(value);
      if (!statement) return fail('Expected @TIME or @TIME as :anchor.', 'Add a timestamp and put a colon before an anchor name.');
      const time = coordinates.resolve(statement[1]!, at);
      if (typeof time !== 'number') return fail(time.message, time.hint, time.code);
      const diagnostic = coordinates.move(time, at, statement[2]);
      if (diagnostic) warnings.push(diagnostic);
      map.duration ??= at;
      continue;
    }
    const transition = assignment.exec(value);
    if (transition) {
      const head = transition[1]!;
      let name = head;
      if (isTimingCoordinate(head)) {
        if (!selected) return fail('A participant-oriented value needs a selected track.', 'Select a track with @TRACK before TIME is VALUE.');
        const time = coordinates.resolve(head, at);
        if (typeof time !== 'number') return fail(time.message, time.hint, time.code);
        coordinates.move(time, at);
        name = selected;
      }
      const draft = tracks.get(name);
      if (!draft) return fail(unknownTrack(name), trackHint);
      if (draft.track.mode === 'clock') return fail('Clock assignments are derived from period, pulse and offset.',
        'Change the clock configuration to change its waveform.', 'text-unsupported');
      const body = transition[2];
      if (!body) return fail('Expected a state value after is.', 'Write a state name or a quoted caption.');
      const tokenAt = offset(at, transition, 2);
      const { token, caption: annotation } = splitTimingStateCaption(body, tokenAt);
      if (!token) return fail('Expected a state value after is.', 'Put a state name before the caption.');
      const mode = draft.track.mode ?? 'robust';
      const piece = splitTimingValuePaint(token);
      if (!piece.token) {
        const message = mode === 'binary' || !token.startsWith('"') ? 'Invalid timing value.' : 'Invalid quoted timing text.';
        return fail(message, 'Write a state word or a complete quoted display string.', 'text-syntax', tokenAt);
      }
      const tailAt = { ...tokenAt, column: tokenAt.column + piece.offset };
      if (piece.tail && !piece.tail.startsWith('#'))
        return fail('Unexpected text after the timing value.', 'After a quoted value use a color suffix or a caption.', 'text-syntax', tailAt);
      if (mode === 'analog') {
        if (!analogDecimal.test(piece.token))
          return fail('Analog signal values must be finite numbers.', 'Write a signed decimal setpoint after is.');
        if (!Number.isFinite(Number(piece.token)))
          return fail('Analog signal values must be finite.', 'Use a finite decimal setpoint.');
      }
      const parsed: TimingSourceValue = mode === 'analog' ? { state: Number(piece.token), warnings: [] }
        : mode === 'binary' ? readBinaryValue(piece.token, tokenAt, draft.path)
        : readCategoricalValue(piece.token, tokenAt, mode, draft.path);
      if ('error' in parsed) return failure(withSourceContext(parsed.error, lines));
      const { state, caption } = parsed;
      const paint = readTimingIntervalPaint(piece.tail, tailAt, mode, state, draft.path);
      if ('error' in paint) return failure(withSourceContext(paint.error, lines));
      const style = paint.style || parsed.style ? { ...parsed.style, ...paint.style } : undefined;
      warnings.push(...parsed.warnings, ...paint.warnings);
      const { cursor } = coordinates;
      if (cursor !== undefined && draft.changes.has(cursor)) {
        warnings.push({ severity: 'warning', code: 'timing-duplicate', path: draft.path, location: at,
          message: 'A value already exists for ' + name + ' at ' + cursor + '; the later assignment is ignored.',
          hint: 'Use distinct times for transitions.' });
        continue;
      }
      for (const stateName of timingValueStates(state)) {
        if (!draft.track.states.includes(stateName)) draft.track.states.push(stateName);
      }
      if (typeof state === 'string' && caption && !draft.captions.has(state)) draft.captions.set(state, caption);
      if (cursor === undefined) {
        draft.track.initial = state;
        if (style) draft.track.initialStyle = style;
        else delete draft.track.initialStyle;
        draft.initialOrigin = at;
      } else {
        draft.changes.set(cursor, { value: state, at, ...(style && { style }) });
      }
      if (annotation) {
        const time = cursor ?? 0;
        const path = addTimingNote(input.notes ??= [], map,
          { track: name, at: time, label: annotation.text, position: 'top', shape: 'plain' }, at, annotation.rows);
        coordinates.observe(time, at);
        if (cursor === undefined) warnings.push({ severity: 'warning', code: 'timing-caption-initial', path, location: at,
          message: 'PlantUML omits a bare initial caption. Inkstick displays it as an annotation.',
          hint: 'Place the assignment after @0 for a timed caption.' });
      }
      continue;
    }
    if (signalHead.test(value))
      return fail('Malformed timing track declaration.', 'Use a bare ID or a quoted display followed by as ID.');
    if (/^(?:compact|mode|hide|manual|highlight|note|scale|skinparam|use|url|newpage)\b/i.test(value) || /(?:->|\s+has\s+)/.test(value))
      return fail('This timing notation or directive is not implemented.', 'Use a robust track with numeric cursors or named anchors.', 'text-unsupported');
    return fail('Expected a timing track, @time, value assignment or duration constraint.',
      'Write robust Sensor, select @time, then write Sensor is STATE.');
  }

  if (!tracks.size) return failure(withSourceContext({
    severity: 'error', code: 'text-syntax', path: '$', location: map.$!, message: 'Timing source needs at least one track.',
    hint: 'Declare a track with robust ID.',
  }, lines));
  const window = coordinates.window(authoredDuration);
  const { start } = window;
  if (start !== 0) {
    input.startTime = start;
    map.startTime = window.at!;
  }
  input.duration = window.duration;
  if (coordinates.timeFormat) {
    // PlantUML Timing, “Change Date Format”. Calendar cursor positions are
    // always UTC. The configured zone applies to ruler captions.
    // https://plantuml.com/timing-diagram#change-date-format
    input.timeFormat = { kind: coordinates.timeFormat,
      ...(coordinates.timeFormat === 'date' && {
        ...(calendarPattern !== undefined && { pattern: calendarPattern }),
        ...(timeZone !== undefined && timeZone !== 'UTC' && { timeZone }),
      }) };
    input.unit ??= 's';
  }
  if (input.timeAxis === 'manual') {
    input.timeTicks = coordinates.ticks(window).map(({ tick, at }, index) => {
      const slot = 'timeTicks.' + index;
      map[slot] = map[slot + '.at'] = map[slot + '.label'] = at;
      return tick;
    });
  }
  lowerTracks(tracks, input, map, start);
  const exportOptions = sizing.finish();
  pageStyles.noteTimingRuler(input.timeAxis !== 'hidden');
  const style = pageStyles.finish(input.type, annotations.fields, exportOptions);
  const diagnostics = [...warnings, ...sizing.diagnostics, ...pageStyles.diagnostics];
  if (pageStyles.error) return failure(...diagnostics, pageStyles.error);
  if (diagnostics.some(diagnostic => diagnostic.severity === 'error')) return failure(...diagnostics);
  return {
    ok: true, input: { ...input, ...annotations.fields, ...mainframe.fields, ...style },
    sourceMap: map, diagnostics, sourceStyleFamily: 'timing',
  };
}

const trackHint = 'Declare the track before its changes or configuration.';
const unknownTrack = (id: string) => 'Unknown timing track "' + id + '".';
const failure = (...diagnostics: Diagnostic[]): TextCompilation => ({ ok: false, diagnostics });

function offset(at: SourceLocation, match: RegExpExecArray, group: number): SourceLocation {
  return { ...at, column: at.column + match.indices![group]![0] };
}

function mapDisplay(map: SourceMap, path: string, display: Display): void {
  map[path] = display.location;
  display.rows.forEach((row, index) => { map[path + '.$display.' + index] = row; });
}

function lowerTracks(drafts: Map<string, TrackDraft>, input: TimingText, map: SourceMap, start: number): void {
  let generated = 0;
  for (const { track, path, orderedCatalog, captions, changes, initialOrigin } of drafts.values()) {
    if (!normalizedId.test(track.id)) {
      do { track.id = '_track_' + ++generated; } while (drafts.has(track.id));
    }
    // The bare initial caption survives as a separate pre-time display.
    // At the left boundary the timed assignment establishes the actual value.
    if (initialOrigin) {
      track.prelude = { state: track.initial, ...(track.initialStyle && { style: track.initialStyle }) };
      map[path + '.prelude'] = map[path + '.prelude.state'] = map[path + '.initial'] = initialOrigin;
      if (track.initialStyle) map[path + '.initialStyle'] = map[path + '.prelude.style'] = initialOrigin;
    }
    const first = changes.get(start);
    if (first) {
      track.initial = first.value;
      if (first.style) {
        track.initialStyle = first.style;
        map[path + '.initialStyle'] = first.at;
      } else {
        delete track.initialStyle;
        delete map[path + '.initialStyle'];
      }
      map[path + '.initial'] = first.at;
      changes.delete(start);
    }
    const events = [...changes].sort(([a], [b]) => a - b);
    for (const [index, [at, { value, style, at: origin }]] of events.entries()) {
      track.changes.push({ at, state: value, ...(style && { style }) });
      const slot = path + '.changes.' + index;
      map[slot] = map[slot + '.at'] = map[slot + '.state'] = origin;
      if (style) map[slot + '.style'] = origin;
    }
    if (track.mode === 'robust' && !orderedCatalog) {
      // PlantUML Timing, “Order state of robust signal”. Inferred rows stack
      // opposite their first appearance in the normalized chronological trace.
      const values = [track.prelude?.state, track.initial, ...track.changes.map(change => change.state)];
      track.states = [...new Set(values.flatMap(state => state === undefined ? [] : timingValueStates(state)))].reverse();
    }
    track.states.forEach((name, index) => {
      const caption = captions.get(name);
      if (caption) mapDisplay(map, path + '.states.' + index, caption);
    });
    input.tracks.push(track);
  }
  for (const links of [input.constraints, input.messages]) {
    for (const link of links ?? []) {
      link.from.track = drafts.get(link.from.track)!.track.id;
      link.to.track = drafts.get(link.to.track)!.track.id;
    }
  }
  for (const note of input.notes ?? []) note.track = drafts.get(note.track)!.track.id;
}
