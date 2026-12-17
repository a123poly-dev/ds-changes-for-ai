import avatarPlaceholderIcon from './icons/avatar-placeholder.svg';
import checkIcon from './icons/check.svg';
import plusIcon from './icons/plus.svg';
import reloadIcon from './icons/reload.svg';
import {
  addItem,
  buildListSections,
  clearChecks,
  emptyPageChanges,
  formatDate,
  latestActivity,
  setChecked,
  setNote,
  setStatus,
} from '../shared/changes';
import type { ChangeStatus, Edit, ListedItem, PageChanges, Row } from '../shared/changes';
import { scanTopLevel } from '../shared/scan';
import { mirrorToFile, pageOfNode } from './persistence';

const { widget } = figma;
const {
  AutoLayout,
  Text,
  SVG,
  Input,
  Image,
  useSyncedState,
  useEffect,
  usePropertyMenu,
  useWidgetNodeId,
  waitForTask,
} = widget;

const color = {
  brand: '#9349F6',
  brandSurface: '#F5EDFE',
  textPrimary: '#252525',
  textSecondary: '#6D6D6D',
  textTertiary: '#A3A3A3',
  checkboxSurface: '#E7E7E7',
  changedSurface: '#FCECED',
  changedText: '#BD271F',
  newSurface: '#EDF0FE',
  newText: '#3655F6',
  inputBorder: '#A3A3A3',
  noteSurface: '#E7D3FC',
  surface: '#FFFFFF',
};
const FONT = 'Geist';
const PANEL_WIDTH = 280;
const NOTE_SIZE = 248;
const NOTE_PADDING = 16;
const REMOVE_NOTE = 'remove-note';
const STATUS_LABELS: Record<ChangeStatus, string> = { new: 'New', changed: 'Changed' };
const NEXT_STATUS: Record<ChangeStatus, ChangeStatus> = { new: 'changed', changed: 'new' };

const noteShadow: WidgetJSX.Effect[] = [
  { type: 'drop-shadow', color: { r: 0.17, g: 0.04, b: 0.35, a: 0.17 }, offset: { x: 0, y: 6 }, blur: 12, spread: 4 },
];

function currentEdit(): Edit {
  return { now: new Date().toISOString(), user: figma.currentUser?.name ?? 'Unknown' };
}

function DsChangesWidget() {
  const widgetId = useWidgetNodeId();
  const [pageChanges, setPageChanges] = useSyncedState<PageChanges>('pageChanges', emptyPageChanges('', ''));
  const [scanned, setScanned] = useSyncedState<ListedItem[]>('scanned', []);
  const [editorPhotoUrl, setEditorPhotoUrl] = useSyncedState<string | null>('editorPhotoUrl', null);
  const [isNoteOpen, setIsNoteOpen] = useSyncedState('isNoteOpen', false);
  const [isAskingItemName, setIsAskingItemName] = useSyncedState('isAskingItemName', false);
  const [rescannedAt, setRescannedAt] = useSyncedState<string | null>('rescannedAt', null);
  const [rescannedBy, setRescannedBy] = useSyncedState<string | null>('rescannedBy', null);

  // Only on insert: fill the list and stamp the time. After that the list refreshes
  // on ↻ (which also stamps the time) and before each tick, not on every render.
  useEffect(() => {
    if (rescannedAt) return;
    waitForTask(rescanAndStamp());
  });

  async function rescanAndStamp() {
    const edit = currentEdit();
    setRescannedAt(edit.now);
    setRescannedBy(edit.user);
    setEditorPhotoUrl(figma.currentUser?.photoUrl ?? null);
    await rescan();
  }

  async function rescan() {
    const page = await pageOfNode(widgetId);
    if (!page) return;
    const items = scanTopLevel(page.children);
    if (JSON.stringify(items) !== JSON.stringify(scanned)) setScanned(items);
  }

  async function applyEdit(update: (current: PageChanges, edit: Edit) => PageChanges) {
    const updated = update(pageChanges, currentEdit());
    if (updated === pageChanges) return;
    const page = await pageOfNode(widgetId);
    if (!page) return;
    const next = { ...updated, pageId: page.id, pageName: page.name };
    setPageChanges(next);
    setEditorPhotoUrl(figma.currentUser?.photoUrl ?? null);
    await mirrorToFile(page, pageChanges, next);
  }

  async function addSelectionOrAskName() {
    const selected = figma.currentPage.selection.filter((node) => node.id !== widgetId);
    if (selected.length === 0) {
      setIsAskingItemName(true);
      return;
    }
    const items: ListedItem[] = selected.map((node) => ({
      key: node.id,
      nodeId: node.id,
      name: node.name,
      kind: node.type === 'COMPONENT' || node.type === 'COMPONENT_SET' ? 'component' : 'other',
    }));
    await applyEdit((current, edit) => items.reduce((changes, item) => addItem(changes, item, edit), current));
  }

  // Widgets can't listen to keys (no Esc), so removing the note lives in the toolbar
  // Figma shows when the card is selected.
  const isNoteShown = isNoteOpen || pageChanges.note !== '';
  usePropertyMenu(
    isNoteShown ? [{ itemType: 'action', propertyName: REMOVE_NOTE, tooltip: 'Remove note' }] : [],
    async ({ propertyName }) => {
      if (propertyName !== REMOVE_NOTE) return;
      setIsNoteOpen(false);
      await applyEdit((current, edit) => setNote(current, '', edit));
    },
  );

  const sections = buildListSections(scanned, pageChanges);
  const hasChecks = pageChanges.changes.length > 0;
  const activity = latestActivity(pageChanges, { at: rescannedAt, by: rescannedBy });
  const headerName = activity.by ?? '';
  const headerDate = activity.at;

  function Checkbox({ checked }: { checked: boolean }) {
    return (
      <AutoLayout
        name="Check"
        width={20}
        height={20}
        cornerRadius={4}
        fill={checked ? color.brand : color.checkboxSurface}
        horizontalAlignItems="center"
        verticalAlignItems="center"
      >
        {checked && <SVG src={checkIcon} width={16} height={16} />}
      </AutoLayout>
    );
  }

  function ListRow({ row }: { row: Row }) {
    const isNew = row.status === 'new';
    return (
      <AutoLayout name="List item" width="fill-parent" padding={2} spacing={8}>
        <AutoLayout
          width="fill-parent"
          spacing={8}
          tooltip={row.nodeId ? undefined : 'Typed item, no layer'}
          onClick={async () => {
            const { checked, status, ...item } = row;
            await rescan();
            await applyEdit((current, edit) => setChecked(current, item, !checked, edit));
          }}
        >
          <Checkbox checked={row.checked} />
          <Text width="fill-parent" fontFamily={FONT} fontSize={14} lineHeight={20} fill={color.textPrimary}>
            {row.name}
          </Text>
        </AutoLayout>
        {row.checked && (
          <AutoLayout name="Badge column" padding={{ top: 1 }}>
            <AutoLayout
              name="Badge"
              padding={{ vertical: 3, horizontal: 4 }}
              cornerRadius={4}
              fill={isNew ? color.newSurface : color.changedSurface}
              tooltip={`Switch to ${STATUS_LABELS[NEXT_STATUS[row.status]]}`}
              onClick={() => applyEdit((current, edit) => setStatus(current, row.key, NEXT_STATUS[row.status], edit))}
            >
              <Text fontFamily={FONT} fontWeight={500} fontSize={12} lineHeight={12} fill={isNew ? color.newText : color.changedText}>
                {STATUS_LABELS[row.status]}
              </Text>
            </AutoLayout>
          </AutoLayout>
        )}
      </AutoLayout>
    );
  }

  function GroupTitle({ title }: { title: string }) {
    return (
      <Text width="fill-parent" fontFamily={FONT} fontWeight={600} fontSize={10} textCase="upper" fill={color.textTertiary}>
        {title}
      </Text>
    );
  }

  function AddButton({ label, onClick }: { label: string; onClick: () => void | Promise<void> }) {
    return (
      <AutoLayout name="Add button" padding={{ vertical: 2 }} spacing={4} verticalAlignItems="center" onClick={onClick}>
        <SVG src={plusIcon} width={24} height={24} />
        <Text fontFamily={FONT} fontWeight={500} fontSize={14} lineHeight={20} fill={color.textSecondary} hoverStyle={{ fill: color.textPrimary }}>
          {label}
        </Text>
      </AutoLayout>
    );
  }

  const header = (
    <AutoLayout name="Header" width="fill-parent" padding={{ vertical: 12, horizontal: 16 }} spacing="auto" verticalAlignItems="center" fill={color.brandSurface}>
      <AutoLayout spacing={4} verticalAlignItems="center">
        {editorPhotoUrl ? (
          <Image src={editorPhotoUrl} width={20} height={20} cornerRadius={10} />
        ) : (
          <SVG src={avatarPlaceholderIcon} width={20} height={20} />
        )}
        <Text fontFamily={FONT} fontWeight={500} fontSize={14} lineHeight={20} fill={color.brand}>
          {headerName}
        </Text>
      </AutoLayout>
      <AutoLayout spacing={8} verticalAlignItems="center">
        <Text fontFamily={FONT} fontWeight={500} fontSize={10} lineHeight={20} textCase="upper" fill={color.textSecondary}>
          {headerDate ? formatDate(headerDate) : ''}
        </Text>
        <AutoLayout tooltip="Rescan page" onClick={() => rescanAndStamp()}>
          <SVG src={reloadIcon} width={16} height={16} />
        </AutoLayout>
      </AutoLayout>
    </AutoLayout>
  );

  const componentsGroup = (
    <AutoLayout name="Components" direction="vertical" width="fill-parent" spacing={8}>
      <GroupTitle title="Components" />
      {sections.components.length === 0 && (
        <Text fontFamily={FONT} fontSize={12} lineHeight={20} fill={color.textTertiary}>
          No components on this page
        </Text>
      )}
      {sections.components.map((row) => (
        <ListRow key={row.key} row={row} />
      ))}
    </AutoLayout>
  );

  const otherGroup = (
    <AutoLayout name="Other" direction="vertical" width="fill-parent" spacing={8}>
      <GroupTitle title="Other" />
      {sections.other.map((row) => (
        <ListRow key={row.key} row={row} />
      ))}
      {isAskingItemName && (
        <AutoLayout name="List item (new)" width="fill-parent" padding={{ horizontal: 2 }} spacing={8} verticalAlignItems="center">
          <Checkbox checked={false} />
          <Input
            value=""
            placeholder="ex. Spec"
            width="fill-parent"
            fontFamily={FONT}
            fontSize={14}
            lineHeight={20}
            fill={color.textPrimary}
            placeholderProps={{ fill: color.textSecondary }}
            inputBehavior="truncate"
            inputFrameProps={{ stroke: color.inputBorder, strokeWidth: 1, cornerRadius: 4, padding: { vertical: 6, horizontal: 8 } }}
            onTextEditEnd={async ({ characters }) => {
              setIsAskingItemName(false);
              const name = characters.trim();
              if (!name) return;
              const item: ListedItem = { key: `text:${Date.now()}`, nodeId: null, name, kind: 'other' };
              await applyEdit((current, edit) => addItem(current, item, edit));
            }}
          />
        </AutoLayout>
      )}
      <AddButton label="Item list" onClick={addSelectionOrAskName} />
    </AutoLayout>
  );

  const noteGroup = (
    <AutoLayout name="Note" direction="vertical" width="fill-parent" spacing={8}>
      <GroupTitle title="Note" />
      {isNoteShown ? (
        // At least 248×248, grows with the text. The input sits inside with no stroke of its own,
        // so the only outlines while typing are Figma's own edit indicators.
        <AutoLayout
          key="sticky-note"
          name="Sticky note"
          width={NOTE_SIZE}
          minHeight={NOTE_SIZE}
          padding={NOTE_PADDING}
          fill={color.noteSurface}
          effect={noteShadow}
        >
          <Input
            value={pageChanges.note}
            placeholder="Type anything…"
            width="fill-parent"
            fontFamily={FONT}
            fontSize={14}
            lineHeight={20}
            fill={color.textPrimary}
            placeholderProps={{ fill: color.textSecondary }}
            inputBehavior="multiline"
            inputFrameProps={{ minHeight: NOTE_SIZE - NOTE_PADDING * 2 }}
            onTextEditEnd={async ({ characters }) => {
              await applyEdit((current, edit) => setNote(current, characters, edit));
            }}
          />
        </AutoLayout>
      ) : (
        // A distinct key makes Figma build a fresh node instead of reusing the sticky's
        // (reusing it kept the sticky's size and padding around this button).
        <AddButton key="add-note" label="Add note" onClick={() => setIsNoteOpen(true)} />
      )}
    </AutoLayout>
  );

  const footer = (
    <AutoLayout name="Actions footer" width="fill-parent" padding={{ top: 16, bottom: 8, horizontal: 16 }} spacing="auto" verticalAlignItems="center">
      <Text fontFamily={FONT} fontSize={12} lineHeight={20} fill={color.textSecondary} textDecoration="underline" href="https://apoly.pro">
        apoly.pro
      </Text>
      <Text
        fontFamily={FONT}
        fontWeight={500}
        fontSize={12}
        lineHeight={20}
        fill={color.textSecondary}
        opacity={hasChecks ? 1 : 0.4}
        hoverStyle={hasChecks ? { fill: color.textPrimary } : undefined}
        onClick={hasChecks ? () => applyEdit((current, edit) => clearChecks(current, edit)) : undefined}
      >
        Clear all checks
      </Text>
    </AutoLayout>
  );

  return (
    <AutoLayout name="DS Changes" direction="vertical" width={PANEL_WIDTH} spacing={16} fill={color.surface} cornerRadius={8}>
      {header}
      <AutoLayout name="Body" direction="vertical" width="fill-parent" padding={{ horizontal: 16 }} spacing={16}>
        {componentsGroup}
        {otherGroup}
        {noteGroup}
      </AutoLayout>
      {footer}
    </AutoLayout>
  );
}

widget.register(DsChangesWidget);
