import { useState } from 'react'
import { Plus, X, Pencil, Repeat, ChevronsUp, ChevronsDown, Archive } from 'lucide-react'
import { useLanguage } from '@/contexts/LanguageContext'
import { useConfirm } from '@/contexts/ConfirmContext'
import { TodoModal } from './TodoModal'
import type { Todo } from '@/types/types'
import { TextInput } from '@/components/ui/Field'

interface TodoListCardProps {
  title: string
  todos: Todo[]
  // Left out for lists that only collect tasks made elsewhere (the Feedback list), which hides
  // the "new task" button.
  onAdd?: (
    title: string,
    dueDate: string | null,
    details: string | null,
    isRecurring: boolean,
    eventId?: string
  ) => Promise<void>
  // With onAdd: the new-task form also asks which event the task belongs to
  eventChoices?: { id: string; label: string }[]
  onEdit: (
    id: string,
    title: string,
    dueDate: string | null,
    details: string | null,
    isRecurring: boolean
  ) => Promise<void>
  onToggle: (id: string, isDone: boolean) => Promise<void>
  onSetDueDate: (id: string, dueDate: string | null) => Promise<void>
  onMoveUp: (id: string) => void
  onMoveDown: (id: string) => void
  onDelete: (id: string) => Promise<void>
  // Only passed for event lists — removes the whole list once the event is over.
  onClearList?: () => Promise<void>
  // Splits the list into labelled subsections (the Feedback list: one per event), each under a
  // golden divider with its name. `todos` still holds every task of the card.
  groups?: { key: string; label: string; todos: Todo[] }[]
}

const DAY_MS = 24 * 60 * 60 * 1000
const isoDate = (date: Date): string => date.toISOString().slice(0, 10)

// Red once overdue, amber inside a week, neutral otherwise — same threshold the Dashboard's
// deadline banner above uses to decide what's worth surfacing at all.
const dueDateClass = (dueDate: string): string => {
  const today = isoDate(new Date())
  if (dueDate < today) return 'text-red-400'
  const weekOut = isoDate(new Date(Date.now() + 7 * DAY_MS))
  if (dueDate <= weekOut) return 'text-amber-400'
  return 'text-foreground/40'
}

// A recurring todo (e.g. "Do our taxes") shouldn't sit visible in the list all year round —
// it's only relevant for a stretch of time around its own due date. Hidden entirely (not
// just visually muted) until it's within this many days of coming due; completing it renews
// it a year out (see AdminDashboard.tsx's handleToggleTodo), which is exactly when it should
// go quiet again. Direct feedback 2026-09-22, following up on the first version of this
// feature reactivating a just-finished task up to a year before it was actually relevant.
const RECURRING_LEAD_DAYS = 30
const isRecurringDormant = (todo: Todo): boolean => {
  if (!todo.is_recurring || !todo.due_date) return false
  const leadDate = isoDate(new Date(Date.now() + RECURRING_LEAD_DAYS * DAY_MS))
  return todo.due_date > leadDate
}

// Fixed box size for the date field regardless of whether it's empty or filled — a plain
// `width` utility alone still let the browser's native date control grow/shrink to fit its
// placeholder vs. a real value, direct feedback 2026-09-20.
const DATE_INPUT_SIZE = 'w-[130px] min-w-[130px] max-w-[130px]'

interface TodoRowProps {
  todo: Todo
  showArrows: boolean
  isFirst: boolean
  isLast: boolean
  onToggle: (id: string, isDone: boolean) => Promise<void>
  onSetDueDate: (id: string, dueDate: string | null) => Promise<void>
  onMoveUp: (id: string) => void
  onMoveDown: (id: string) => void
  onDelete: (id: string) => Promise<void>
  onEditClick: (todo: Todo) => void
}

const TodoRow = ({
  todo,
  showArrows,
  isFirst,
  isLast,
  onToggle,
  onSetDueDate,
  onMoveUp,
  onMoveDown,
  onDelete,
  onEditClick,
}: TodoRowProps) => (
  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm group">
    {showArrows ? (
      <div className="flex flex-col shrink-0">
        <button
          type="button"
          disabled={isFirst}
          onClick={() => onMoveUp(todo.id)}
          className="text-accent/50 hover:text-accent disabled:opacity-20 disabled:hover:text-accent/50"
        >
          <ChevronsUp className="h-3 w-3" />
        </button>
        <button
          type="button"
          disabled={isLast}
          onClick={() => onMoveDown(todo.id)}
          className="text-accent/50 hover:text-accent disabled:opacity-20 disabled:hover:text-accent/50"
        >
          <ChevronsDown className="h-3 w-3" />
        </button>
      </div>
    ) : (
      <div className="w-3 shrink-0" />
    )}
    <input
      type="checkbox"
      checked={todo.is_done}
      onChange={(e) => onToggle(todo.id, e.target.checked)}
      className="accent-accent shrink-0 h-4 w-4"
    />
    {/* Title + details stacked as one block, not a separate line below the row — with the
        row itself vertically centered (items-center above), the checkbox/arrows naturally
        center against this whole block when details is present, and sit centered next to
        the title alone when it isn't. Contacts-row style, direct feedback 2026-09-20. */}
    <div className="flex-1 min-w-[100px]">
      <div
        className={`truncate flex items-center gap-1.5 ${todo.is_done ? 'line-through text-foreground/30' : 'text-foreground'}`}
      >
        <span className="truncate">{todo.title}</span>
        {todo.is_recurring && (
          <span title="Återkommer varje år" className="shrink-0 text-accent/60">
            <Repeat className="h-3 w-3" />
          </span>
        )}
      </div>
      {todo.details && (
        <div className="text-[11px] text-accent/80 italic truncate">{todo.details}</div>
      )}
    </div>
    {/* Edit/delete come before the date field, not after — they're invisible until hover
        (opacity-0) but still reserve their width, so if they trailed the date field it
        would never actually sit flush against the card's right edge (under the header's
        "+" button) even though it looks that way on hover. Direct feedback 2026-09-21: the
        date field itself should be the rightmost thing, not the icons after it. The
        separate decorative Calendar icon that used to sit to the left of the input was
        dropped too — the native date input already renders its own calendar icon, so it
        was a duplicate that just ate into the title's space. */}
    <div className="flex items-center gap-1 shrink-0 ml-auto">
      <button
        type="button"
        onClick={() => onEditClick(todo)}
        title="Redigera"
        className="text-foreground/20 hover:text-accent transition-colors shrink-0 opacity-0 group-hover:opacity-100"
      >
        <Pencil className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onDelete(todo.id)}
        title="Ta bort"
        className="text-foreground/20 hover:text-red-400 transition-colors shrink-0 opacity-0 group-hover:opacity-100"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      <TextInput
        size="xs"
        type="date"
        value={todo.due_date ?? ''}
        onChange={(e) => onSetDueDate(todo.id, e.target.value || null)}
        className={`${DATE_INPUT_SIZE} shrink-0 !h-10 py-0 !text-[11px] px-1 ${
          todo.is_done ? 'text-foreground/20' : dueDateClass(todo.due_date ?? '9999-99-99')
        }`}
      />
    </div>
  </div>
)

// One checklist — reused for both the org-wide list and each upcoming event's own list, the
// only difference between them being which `todos` slice and which closures (carrying the
// right event_id, or null) the caller passes in.
//
// Dated tasks always sort by due_date (soonest first) with no manual override — mixing a
// date sort with a hand-picked one made moving a dated task look wrong, since its visible
// date no longer matched where it landed. Tasks with no deadline get their own group
// underneath, ordered by display_order, which is the only thing the up/down arrows ever
// touch. Direct feedback, 2026-09-20.
export const TodoListCard = ({
  title,
  todos,
  onAdd,
  onEdit,
  onToggle,
  onSetDueDate,
  onMoveUp,
  onMoveDown,
  onDelete,
  onClearList,
  groups,
  eventChoices,
}: TodoListCardProps) => {
  const { t } = useLanguage()
  const confirm = useConfirm()
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [editingTodo, setEditingTodo] = useState<Todo | null>(null)

  const handleSave = async (
    todoTitle: string,
    dueDate: string | null,
    details: string | null,
    isRecurring: boolean,
    eventId?: string
  ) => {
    if (editingTodo) {
      await onEdit(editingTodo.id, todoTitle, dueDate, details, isRecurring)
    } else {
      await onAdd?.(todoTitle, dueDate, details, isRecurring, eventId)
    }
  }

  const handleClearList = async () => {
    if (!onClearList) return
    const ok = await confirm({
      title: t('Ta bort listan?', 'Delete the list?'),
      message: t(
        `Hela listan för ${title} tas bort och alla uppgifter raderas för alltid. Det går inte att ångra.`,
        `The whole list for ${title} is removed and all its tasks are deleted for good. This cannot be undone.`
      ),
      confirmLabel: t('Ta bort listan', 'Delete the list'),
      destructive: true,
    })
    if (ok) await onClearList()
  }

  // The tasks of one list (or one subsection of it) as dated groups, then undated ones, then done.
  const renderBody = (list: Todo[]) => {
    const pending = list.filter((td) => !td.is_done && !isRecurringDormant(td))
    // Sorted by (date, display_order) — different dates never compete with each other, but
    // tasks sharing the exact same date (e.g. several tasks for the same event) use
    // display_order as a tiebreak, which the arrows below can move within that one date's
    // group. Direct feedback 2026-09-21.
    const datedPending = [...pending.filter((td) => td.due_date)].sort((a, b) => {
      const dateCompare = (a.due_date as string).localeCompare(b.due_date as string)
      return dateCompare !== 0 ? dateCompare : a.display_order - b.display_order
    })
    const datedGroups: Todo[][] = []
    for (const todo of datedPending) {
      const lastGroup = datedGroups[datedGroups.length - 1]
      if (lastGroup && lastGroup[0].due_date === todo.due_date) {
        lastGroup.push(todo)
      } else {
        datedGroups.push([todo])
      }
    }
    const datelessPending = [...pending.filter((td) => !td.due_date)].sort(
      (a, b) => a.display_order - b.display_order
    )
    const done = [...list.filter((td) => td.is_done)].sort(
      (a, b) => a.display_order - b.display_order
    )

    if (datedPending.length === 0 && datelessPending.length === 0 && done.length === 0) {
      // Every task here is a dormant recurring one, not due for a while — same
      // "nothing to show" shape as the empty state, but a distinct message so it
      // doesn't read as if the tasks vanished.
      return (
        <p className="text-xs text-foreground/40 italic text-left">
          {t(
            'Inga aktuella uppgifter — återkommande uppgifter dyker upp igen närmare sitt datum.',
            'No current tasks — recurring tasks reappear closer to their date.'
          )}
        </p>
      )
    }

    return (
      <div className="space-y-2">
        {datedPending.length > 0 && (
          <div className="space-y-1.5">
            {datedGroups.map((group) =>
              group.map((todo, index) => (
                <TodoRow
                  key={todo.id}
                  todo={todo}
                  showArrows={group.length > 1}
                  isFirst={index === 0}
                  isLast={index === group.length - 1}
                  onToggle={onToggle}
                  onSetDueDate={onSetDueDate}
                  onMoveUp={onMoveUp}
                  onMoveDown={onMoveDown}
                  onDelete={onDelete}
                  onEditClick={setEditingTodo}
                />
              ))
            )}
          </div>
        )}

        {datelessPending.length > 0 && (
          <div
            className={`space-y-1.5 ${datedPending.length > 0 ? 'pt-1.5 border-t border-accent/10' : ''}`}
          >
            {datelessPending.map((todo, index) => (
              <TodoRow
                key={todo.id}
                todo={todo}
                showArrows
                isFirst={index === 0}
                isLast={index === datelessPending.length - 1}
                onToggle={onToggle}
                onSetDueDate={onSetDueDate}
                onMoveUp={onMoveUp}
                onMoveDown={onMoveDown}
                onDelete={onDelete}
                onEditClick={setEditingTodo}
              />
            ))}
          </div>
        )}

        {done.length > 0 && (
          <div className="space-y-1.5 pt-1.5 border-t border-accent/10">
            {done.map((todo) => (
              <TodoRow
                key={todo.id}
                todo={todo}
                showArrows={false}
                isFirst
                isLast
                onToggle={onToggle}
                onSetDueDate={onSetDueDate}
                onMoveUp={onMoveUp}
                onMoveDown={onMoveDown}
                onDelete={onDelete}
                onEditClick={setEditingTodo}
              />
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="admin-panel velvet-surface p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <h4 className="font-decorative text-sm text-foreground/80 truncate">{title}</h4>
          {onClearList && (
            <button
              type="button"
              onClick={() => void handleClearList()}
              title={t('Arkivera lista (raderar uppgifterna)', 'Archive list (deletes the tasks)')}
              aria-label={t('Arkivera lista', 'Archive list')}
              className="text-foreground/30 hover:text-red-400 transition-colors shrink-0"
            >
              <Archive className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {onAdd && (
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            title={t('Ny uppgift', 'New task')}
            className="p-1 rounded-full border border-accent/20 text-accent/70 hover:text-accent hover:border-accent/50 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {todos.length === 0 ? (
        <p className="text-xs text-foreground/40 italic text-left">
          {t('Inga uppgifter ännu.', 'No tasks yet.')}
        </p>
      ) : groups ? (
        <div className="space-y-3">
          {groups.map((group) => (
            <div key={group.key} className="space-y-2">
              <div className="flex items-center gap-3 pt-1">
                <div className="h-px flex-1 bg-accent/30" />
                <span className="text-[11px] font-semibold uppercase tracking-widest text-accent">
                  {group.label}
                </span>
                <div className="h-px flex-1 bg-accent/30" />
              </div>
              {renderBody(group.todos)}
            </div>
          ))}
        </div>
      ) : (
        renderBody(todos)
      )}

      <TodoModal
        isOpen={isAddOpen || editingTodo !== null}
        editingTodo={editingTodo}
        eventChoices={eventChoices}
        onClose={() => {
          setIsAddOpen(false)
          setEditingTodo(null)
        }}
        onSave={handleSave}
      />
    </div>
  )
}
