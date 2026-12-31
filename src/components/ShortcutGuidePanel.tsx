import React, { useMemo, useState } from 'react';
import {
  Keyboard,
  Layers,
  BringToFront,
  Play,
  Scissors,
  FolderOpen,
  FolderClosed,
  ArrowLeft,
  MousePointerClick,
  MousePointer2,
  Search,
  X,
  ChevronDown,
  ChevronRight,
  Sliders,
} from 'lucide-react';

interface ShortcutGuidePanelProps {
  onBackToCaptions?: () => void;
  onClose?: () => void;
}

interface ShortcutItem {
  keys: string[];
  label: string;
  hint: string;
  accent?: 'cyan' | 'violet' | 'amber' | 'emerald' | 'neutral';
  searchText?: string;
}

interface ShortcutSection {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  items: ShortcutItem[];
}

const SHORTCUT_SECTIONS: ShortcutSection[] = [
  {
    id: 'selection',
    title: 'Timeline Selection (Mouse)',
    subtitle: 'Single & multiple caption clips',
    icon: MousePointer2,
    iconColor: 'text-amber-300',
    items: [
      {
        keys: ['Left Click'],
        label: 'Select Clip (Instant)',
        hint: 'Word ya Line clip par left-click dabate hi select ho jayega',
        accent: 'amber',
        searchText: 'left click single select word line immediate press',
      },
      {
        keys: ['Shift', 'Left Click'],
        label: 'Select Multiple Clips (Range)',
        hint: 'Ek se zyada clips line se select karne ke liye',
        accent: 'amber',
        searchText: 'shift click multi select range premiere',
      },
      {
        keys: ['Ctrl', 'Left Click'],
        label: 'Add / Remove Single Clip',
        hint: 'Multi-select mein kisi clip ko add ya hataane ke liye (Mac: Cmd)',
        accent: 'amber',
        searchText: 'ctrl cmd click toggle multi select',
      },
      {
        keys: ['Click Empty Area'],
        label: 'Clear Selection + Seek',
        hint: 'Khali timeline par click karke selection hatayein',
        accent: 'neutral',
        searchText: 'empty track clear deselect seek playhead',
      },
      {
        keys: ['Escape'],
        label: 'Clear Selection',
        hint: 'Timeline focused ho to selection clear karein',
        accent: 'neutral',
        searchText: 'esc escape clear deselect',
      },
      {
        keys: ['Right / Middle'],
        label: 'Safe (Ignored)',
        hint: 'Right-click ya middle-click se selection kharab nahi hota',
        accent: 'neutral',
        searchText: 'right click middle click safe ignored',
      },
    ],
  },
  {
    id: 'depth',
    title: 'Text Select & Depth Layers',
    subtitle: 'Behind Subject (Peeche) & In Front (Aage)',
    icon: Layers,
    iconColor: 'text-cyan-400',
    items: [
      {
        keys: ['['],
        label: 'Previous Text / Word',
        hint: 'Pichla word ya caption select + seek karein (also ,)',
        accent: 'cyan',
        searchText: 'previous prev bracket comma [ ,',
      },
      {
        keys: [']'],
        label: 'Next Text / Word',
        hint: 'Agla word ya caption select + seek karein (also .)',
        accent: 'cyan',
        searchText: 'next bracket period ] .',
      },
      {
        keys: ['B'],
        label: 'Behind Subject (Peeche)',
        hint: 'Selected word/clip ko speaker ke peeche bhejein',
        accent: 'cyan',
        searchText: 'behind peeche back layer b',
      },
      {
        keys: ['F'],
        label: 'In Front of Subject (Aage)',
        hint: 'Selected word/clip ko speaker ke aage layein',
        accent: 'violet',
        searchText: 'front aage forward layer f',
      },
      {
        keys: ['↑', '↓'],
        label: 'Move Layer Up / Down',
        hint: 'Timeline focused ho to ↑ Behind, ↓ In Front karein',
        accent: 'cyan',
        searchText: 'arrow up down track lane depth',
      },
      {
        keys: ['W'],
        label: 'Switch Word / Line Mode',
        hint: 'Word-by-word aur Full Line timeline ke beech badlein',
        accent: 'amber',
        searchText: 'word line mode toggle w',
      },
      {
        keys: ['L'],
        label: 'Select Whole Line',
        hint: 'Word mode se poori caption line ko ek saath select karein',
        accent: 'neutral',
        searchText: 'whole line select l',
      },
    ],
  },
  {
    id: 'editing',
    title: 'Editing, Duplicate & Undo',
    subtitle: 'Fast changes & mistake recovery',
    icon: Scissors,
    iconColor: 'text-emerald-400',
    items: [
      {
        keys: ['Ctrl', 'Z'],
        label: 'Undo Last Edit',
        hint: 'Pichla change turant wapas karein (Mac: Cmd+Z)',
        accent: 'emerald',
        searchText: 'undo ctrl cmd z',
      },
      {
        keys: ['Ctrl', 'Y'],
        label: 'Redo Edit',
        hint: 'Undo kiya hua change wapas layein (Mac: Cmd+Y)',
        accent: 'emerald',
        searchText: 'redo ctrl cmd y',
      },
      {
        keys: ['Ctrl', 'Shift', 'Z'],
        label: 'Redo (Alternate)',
        hint: 'Redo karne ka doosra shortcut (Mac: Cmd+Shift+Z)',
        accent: 'emerald',
        searchText: 'redo ctrl shift z cmd',
      },
      {
        keys: ['Ctrl', 'D'],
        label: 'Duplicate Selected Clip(s)',
        hint: 'Selected caption ki turant copy banayein (Mac: Cmd+D)',
        accent: 'amber',
        searchText: 'duplicate copy clone ctrl cmd d',
      },
      {
        keys: ['Delete'],
        label: 'Delete Selected Clip(s)',
        hint: 'Timeline focused ho to Delete ya Backspace se hatayein',
        accent: 'neutral',
        searchText: 'delete backspace remove',
      },
      {
        keys: ['Enter'],
        label: 'Save Text Edit',
        hint: 'Caption ya word inline editing save karein',
        accent: 'neutral',
        searchText: 'enter save commit text edit',
      },
      {
        keys: ['Escape'],
        label: 'Cancel Text Edit',
        hint: 'Inline text editing bina save kiye band karein',
        accent: 'neutral',
        searchText: 'escape esc cancel edit',
      },
      {
        keys: ['?'],
        label: 'Open / Close Shot Keys',
        hint: 'Is Shot Keys folder ko kahin se bhi kholein ya band karein',
        accent: 'amber',
        searchText: 'question mark help shortcuts folder ?',
      },
    ],
  },
  {
    id: 'playback',
    title: 'Video Playback & Scrub',
    subtitle: 'Preview control & exact timing',
    icon: Play,
    iconColor: 'text-violet-400',
    items: [
      {
        keys: ['Space'],
        label: 'Play / Pause Video',
        hint: 'Video preview chalayein ya rokein',
        accent: 'violet',
        searchText: 'space play pause video preview',
      },
      {
        keys: ['←', '→'],
        label: 'Jump ±1 Second',
        hint: 'Video 1 second piche ya aage le jayein',
        accent: 'neutral',
        searchText: 'arrow left right jump 1 second seek',
      },
      {
        keys: ['Shift', '←/→'],
        label: 'Fine Frame Step (±0.1s)',
        hint: 'Bilkul exact frame timing par jaane ke liye',
        accent: 'neutral',
        searchText: 'shift arrow left right frame 0.1 fine',
      },
    ],
  },
  {
    id: 'mouse',
    title: 'Mouse Drag, Trim & Zoom',
    subtitle: 'Timeline & video screen controls',
    icon: MousePointerClick,
    iconColor: 'text-cyan-300',
    items: [
      {
        keys: ['Double-Click'],
        label: 'Edit Caption Text',
        hint: 'Video ya timeline text par double-click karke type karein',
        accent: 'neutral',
        searchText: 'double click edit caption word text',
      },
      {
        keys: ['Drag Video Text'],
        label: 'Move Caption Position',
        hint: 'Caption ko screen par upar-neeche ya side mein rakhein',
        accent: 'neutral',
        searchText: 'drag move position video preview',
      },
      {
        keys: ['Drag Clip ←→'],
        label: 'Move Clip Timing',
        hint: 'Timeline clip ko left/right drag karke timing badlein',
        accent: 'cyan',
        searchText: 'drag move timing horizontal clip',
      },
      {
        keys: ['Drag Clip Edge'],
        label: 'Trim Start / End',
        hint: 'Clip ke left ya right kinare ko khinch kar duration badlein',
        accent: 'cyan',
        searchText: 'trim edge resize start end duration',
      },
      {
        keys: ['Drag Clip ↑↓'],
        label: 'Switch Behind / Front',
        hint: 'Clip ko upar (Behind) ya neeche (In Front) track par drop karein',
        accent: 'cyan',
        searchText: 'drag vertical lane behind front switch',
      },
    ],
  },
  {
    id: 'zoom-scroll',
    title: 'Timeline Zoom & Scroll',
    subtitle: 'Captions & B-Roll timelines',
    icon: Sliders,
    iconColor: 'text-violet-300',
    items: [
      {
        keys: ['Mouse Wheel'],
        label: 'Scroll Timeline Left/Right',
        hint: 'Track area par wheel ghumakar aage-piche scroll karein',
        accent: 'neutral',
        searchText: 'wheel scroll horizontal timeline',
      },
      {
        keys: ['Shift', 'Wheel'],
        label: 'Horizontal Scroll',
        hint: 'Trackpad ya mouse se smooth left/right scroll karein',
        accent: 'neutral',
        searchText: 'shift wheel scroll horizontal',
      },
      {
        keys: ['Ctrl', 'Wheel'],
        label: 'Zoom In / Out Timeline',
        hint: 'Timeline ko zoom karein (Mac: Cmd + Wheel)',
        accent: 'violet',
        searchText: 'ctrl cmd wheel zoom in out timeline broll',
      },
    ],
  },
];

const ACCENT_KEY_CLASSES: Record<NonNullable<ShortcutItem['accent']>, string> = {
  cyan: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200',
  violet: 'border-violet-400/45 bg-violet-500/15 text-violet-200',
  amber: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
  emerald: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
  neutral: 'border-white/20 bg-white/[0.07] text-zinc-100',
};

const TOTAL_SHORTCUTS = SHORTCUT_SECTIONS.reduce((sum, s) => sum + s.items.length, 0);

export const ShortcutGuidePanel: React.FC<ShortcutGuidePanelProps> = ({
  onBackToCaptions,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(SHORTCUT_SECTIONS.map((s) => [s.id, true]))
  );

  const normalizedQuery = query.trim().toLowerCase();

  const filteredSections = useMemo(() => {
    if (!normalizedQuery) return SHORTCUT_SECTIONS;
    return SHORTCUT_SECTIONS.map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        const haystack = [
          section.title,
          item.label,
          item.hint,
          item.keys.join(' '),
          item.searchText ?? '',
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(normalizedQuery);
      }),
    })).filter((section) => section.items.length > 0);
  }, [normalizedQuery]);

  const toggleFolder = (id: string) => {
    setOpenFolders((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const allExpanded = SHORTCUT_SECTIONS.every((s) => openFolders[s.id]);
  const toggleAllFolders = () => {
    const nextState = !allExpanded;
    setOpenFolders(Object.fromEntries(SHORTCUT_SECTIONS.map((s) => [s.id, nextState])));
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0C0C12]">
      {/* Header */}
      <div className="p-3 border-b border-white/[0.07] flex items-center justify-between gap-2 bg-[#101018]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-300 shrink-0">
            <FolderOpen className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-white flex items-center gap-1.5 truncate">
              <span>Shot Keys Folder</span>
              <Keyboard className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            </h2>
            <p className="text-[10px] text-zinc-400 truncate">
              {TOTAL_SHORTCUTS} shortcuts — sab editing keys ek jagah
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onBackToCaptions && (
            <button
              type="button"
              onClick={onBackToCaptions}
              className="inline-flex items-center gap-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-2 py-1 text-[10px] font-semibold text-zinc-200 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3 h-3" />
              Captions
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Shot Keys folder"
              title="Close (Esc or ?)"
              className="inline-flex items-center justify-center h-7 w-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-zinc-200 cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Search + Expand/Collapse Toolbar */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search key (e.g. B, Shift, Undo, Zoom)..."
            aria-label="Search shortcut keys"
            className="w-full rounded-lg bg-[#14141F] border border-white/10 focus:border-amber-400/50 pl-8 pr-7 py-1.5 text-[11px] text-white placeholder:text-zinc-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
        {!normalizedQuery && (
          <button
            type="button"
            onClick={toggleAllFolders}
            className="rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 px-2 py-1.5 text-[10px] font-medium text-zinc-300 whitespace-nowrap cursor-pointer transition-colors"
          >
            {allExpanded ? 'Collapse' : 'Expand'}
          </button>
        )}
      </div>

      {/* Quick 3-Step Workflow Banner */}
      {!normalizedQuery && (
        <div className="mx-3 mt-1.5 rounded-xl border border-cyan-400/25 bg-gradient-to-br from-cyan-500/10 via-[#13131E] to-violet-500/10 p-2.5 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
            <BringToFront className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span>3-Step Quick Edit Guide</span>
          </div>
          <div className="text-[10px] text-zinc-300 leading-relaxed space-y-1">
            <p>
              1. Timeline par{' '}
              <kbd className="rounded px-1 py-0.5 bg-amber-500/20 font-mono-tabular text-amber-200">
                Left Click
              </kbd>{' '}
              ya{' '}
              <kbd className="rounded px-1 py-0.5 bg-white/10 font-mono-tabular text-cyan-200">
                [ / ]
              </kbd>{' '}
              se clip select karein.
            </p>
            <p>
              2.{' '}
              <kbd className="rounded px-1 py-0.5 bg-cyan-500/20 font-mono-tabular text-cyan-200">
                B
              </kbd>{' '}
              dabayein <strong>Peeche</strong> bhejne ke liye, ya{' '}
              <kbd className="rounded px-1 py-0.5 bg-violet-500/20 font-mono-tabular text-violet-200">
                F
              </kbd>{' '}
              dabayein <strong>Aage</strong> laane ke liye.
            </p>
            <p>
              3.{' '}
              <kbd className="rounded px-1 py-0.5 bg-white/10 font-mono-tabular text-white">
                Space
              </kbd>{' '}
              dabakar preview dekh lein!
            </p>
          </div>
        </div>
      )}

      {/* Scrollable Shortcut Folder Sections */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {filteredSections.length === 0 ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#12121B] p-4 text-center">
            <p className="text-xs font-medium text-zinc-300">Koi shortcut nahi mila</p>
            <p className="text-[10px] text-zinc-500 mt-1">
              “B”, “Shift”, “Undo”, “Zoom” ya “Drag” search karke dekhein.
            </p>
          </div>
        ) : (
          filteredSections.map((section) => {
            const Icon = section.icon;
            const isExpanded = Boolean(normalizedQuery) || Boolean(openFolders[section.id]);
            return (
              <div
                key={section.id}
                className="rounded-xl border border-white/[0.08] bg-[#12121B] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleFolder(section.id)}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-white/[0.04] transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isExpanded ? (
                      <FolderOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    ) : (
                      <FolderClosed className="w-3.5 h-3.5 text-amber-400/70 shrink-0" />
                    )}
                    <Icon className={`w-3.5 h-3.5 ${section.iconColor} shrink-0`} />
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-white truncate">
                        {section.title}
                      </div>
                      <div className="text-[9.5px] text-zinc-500 truncate">
                        {section.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] font-mono-tabular text-zinc-400">
                      {section.items.length}
                    </span>
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                    {section.items.map((item) => {
                      const keyStyle = ACCENT_KEY_CLASSES[item.accent ?? 'neutral'];
                      return (
                        <div
                          key={`${section.id}-${item.label}`}
                          className="flex items-start justify-between gap-2.5 px-2.5 py-2 hover:bg-white/[0.02] transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-white leading-tight">
                              {item.label}
                            </div>
                            <div className="text-[10px] text-zinc-400 leading-snug mt-0.5">
                              {item.hint}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0 pt-0.5">
                            {item.keys.map((k, idx) => (
                              <React.Fragment key={`${item.label}-${k}-${idx}`}>
                                {idx > 0 && <span className="text-[9px] text-zinc-500">+</span>}
                                <kbd
                                  className={`inline-flex items-center justify-center rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold font-mono-tabular whitespace-nowrap shadow-sm ${keyStyle}`}
                                >
                                  {k}
                                </kbd>
                              </React.Fragment>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
