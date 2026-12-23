import { useRef, useState, type FormEvent } from 'react';
import type { PeerListVisibility, SavedPeerList } from '../types/financial.ts';
import {
  buildCopyCustomListDraft,
  canModifyPeerList,
} from '../utils/peerListPermissions.ts';

export function parseTickersField(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\s,;]+/)
        .map((t) => t.trim().toUpperCase().replace(/\.(NS|BO)$/i, ''))
        .filter((t) => /^[A-Z0-9&._-]{1,20}$/.test(t)),
    ),
  );
}

interface UsePeerListEditorOptions {
  isAdminAuthenticated: boolean;
  currentUserId: string | null;
  onCreatePeerList: (input: {
    name: string;
    tickers: string[];
    sectorTag?: string;
    notes?: string;
    visibility?: PeerListVisibility;
  }) => SavedPeerList | null;
  onUpdatePeerList: (list: SavedPeerList) => void;
  onAfterCreate: () => void;
}

export function usePeerListEditor({
  isAdminAuthenticated,
  currentUserId,
  onCreatePeerList,
  onUpdatePeerList,
  onAfterCreate,
}: UsePeerListEditorOptions) {
  const [editorMode, setEditorMode] = useState<'closed' | 'create' | 'edit' | 'copy'>('closed');
  const [editingList, setEditingList] = useState<SavedPeerList | null>(null);
  const [copySourceName, setCopySourceName] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formSector, setFormSector] = useState('');
  const [formTickers, setFormTickers] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formVisibility, setFormVisibility] = useState<PeerListVisibility>('public');
  const [formError, setFormError] = useState<string | null>(null);

  const editorFormRef = useRef<HTMLFormElement | null>(null);

  const scrollEditorIntoView = () => {
    window.requestAnimationFrame(() => {
      editorFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const openCreateForm = (
    prefillTickers?: string[],
    prefillName?: string,
    prefillSector?: string,
  ) => {
    setEditorMode('create');
    setEditingList(null);
    setCopySourceName(null);
    setFormName(prefillName || '');
    setFormSector(prefillSector || '');
    setFormTickers(prefillTickers ? prefillTickers.join(', ') : '');
    setFormNotes('');
    setFormVisibility(isAdminAuthenticated ? 'public' : 'private');
    setFormError(null);
    scrollEditorIntoView();
  };

  const openCopyForm = (list: SavedPeerList) => {
    const draft = buildCopyCustomListDraft(list);
    setEditorMode('copy');
    setEditingList(null);
    setCopySourceName(draft.sourceListName);
    setFormName(draft.name);
    setFormSector(draft.sectorTag);
    setFormTickers(draft.tickers.join(', '));
    setFormNotes(draft.notes);
    setFormVisibility(draft.visibility);
    setFormError(null);
    scrollEditorIntoView();
  };

  const openEditForm = (list: SavedPeerList) => {
    if (!canModifyPeerList(list, { isAdminAuthenticated, currentUserId })) {
      openCopyForm(list);
      return;
    }
    setEditorMode('edit');
    setEditingList(list);
    setCopySourceName(null);
    setFormName(list.name);
    setFormSector(list.sectorTag || '');
    setFormTickers(list.tickers.join(', '));
    setFormNotes(list.notes || '');
    setFormVisibility(list.visibility === 'private' ? 'private' : 'public');
    setFormError(null);
    scrollEditorIntoView();
  };

  const closeForm = () => {
    setEditorMode('closed');
    setEditingList(null);
    setCopySourceName(null);
    setFormError(null);
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = formName.trim();
    if (!trimmedName) {
      setFormError('Enter a name for this peer list.');
      return;
    }
    const parsedTickers = parseTickersField(formTickers);
    if (parsedTickers.length === 0) {
      setFormError('Enter at least 1 valid NSE/BSE ticker symbol separated by commas or spaces.');
      return;
    }

    if (editorMode === 'edit' && editingList) {
      onUpdatePeerList({
        ...editingList,
        name: trimmedName,
        tickers: parsedTickers,
        sectorTag: formSector.trim() || undefined,
        notes: formNotes.trim() || undefined,
        visibility: formVisibility,
        updatedAt: new Date().toISOString(),
      });
    } else {
      onCreatePeerList({
        name: trimmedName,
        tickers: parsedTickers,
        sectorTag: formSector.trim() || undefined,
        notes: formNotes.trim() || undefined,
        visibility: formVisibility,
      });
      onAfterCreate();
    }
    closeForm();
  };

  return {
    editorFormRef,
    editorMode,
    editingList,
    copySourceName,
    formName,
    formSector,
    formTickers,
    formNotes,
    formVisibility,
    formError,
    setFormName,
    setFormSector,
    setFormTickers,
    setFormNotes,
    setFormVisibility,
    openCreateForm,
    openCopyForm,
    openEditForm,
    closeForm,
    handleFormSubmit,
  };
}
