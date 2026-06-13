# Component Specs — Missing Critical Components

## 1. NavigationBar

**Purpose:** Primary navigation for the app shell (horizontal top nav or vertical sidebar).

### Props
```typescript
interface NavItem {
  label: string;
  path: string;
  icon?: ReactNode;
  badge?: string | number;
  disabled?: boolean;
  children?: NavItem[]; // For nested menus
}

interface NavigationBarProps {
  items: NavItem[];
  activePath: string;
  onNavigate: (path: string) => void;
  variant?: 'horizontal' | 'vertical' | 'compact';
  className?: string;
}
```

### Variants
| Variant | Use case |
|---------|----------|
| `horizontal` | Top navigation bar in app shell |
| `vertical` | Sidebar navigation with nested groups |
| `compact` | Collapsed sidebar (icon-only) |

### States
- **Default** — inactive item with muted styling
- **Active** — highlighted item matching `activePath`
- **Hover** — subtle background change
- **Disabled** — reduced opacity, no pointer events

### Accessibility
- Semantic `<nav>` element with `aria-label="Main navigation"`
- `aria-current="page"` on active item
- Keyboard arrow navigation for nested items
- Focus-visible ring matching app theme

---

## 2. PageHeader

**Purpose:** Consistent top-of-page header for every route — title, breadcrumbs, actions.

### Props
```typescript
interface Breadcrumb {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumbs?: Breadcrumb[];
  actions?: ReactNode;
  variant?: 'default' | 'compact';
  className?: string;
}
```

### Accessibility
- `<nav aria-label="Breadcrumb">` with `aria-current="page"` on last item
- Heading hierarchy: title renders as `<h1>`
- Actions area receives keyboard focus in logical order after breadcrumbs

---

## 3. FormField

**Purpose:** Standardized form field wrapper — label, input, validation, hint text.

### Props
```typescript
interface FormFieldProps {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  required?: boolean;
  disabled?: boolean;
  children: ReactNode;
  variant?: 'default' | 'inline';
  className?: string;
}
```

### States
- **Default** — label + input + optional hint
- **Error** — label + input (error border) + error message with `role="alert"`
- **Disabled** — reduced opacity on entire field
- **Focused** — input focus ring + label highlight

### Accessibility
- Uses native `<label htmlFor={name}>` for association
- Error message connected via `aria-describedby={errorId}`
- Required indicator (*) with `aria-required="true"`
- Hint text connected via `aria-describedby`

---

## 4. DataTable

**Purpose:** Tabular data display with sorting, pagination, and empty/loading states.

### Props
```typescript
interface Column<T> {
  key: string;
  header: string;
  sortable?: boolean;
  render?: (row: T) => ReactNode;
  width?: string;
}

interface PaginationConfig {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  sortable?: boolean;
  pagination?: PaginationConfig;
  onRowClick?: (row: T) => void;
  variant?: 'default' | 'compact' | 'striped';
  loading?: boolean;
  emptyState?: ReactNode;
  error?: string;
  className?: string;
}
```

### States
- **Loading** — skeleton rows
- **Empty** — EmptyState component with optional action
- **Error** — error banner with retry action
- **Populated** — normal data display

### Accessibility
- Semantic `<table>` with `<thead>`, `<tbody>`
- `aria-sort` on sortable column headers
- `role="rowgroup"` for proper screen reader navigation
- Row keyboard navigation with arrow keys

---

## 5. ProgressStepper

**Purpose:** Multi-step flow indicator with numbered/checkmark steps. Critical for onboarding and novel creation flows.

### Props
```typescript
interface Step {
  id: string;
  label: string;
  description?: string;
  status: 'completed' | 'active' | 'upcoming' | 'error';
}

interface ProgressStepperProps {
  steps: Step[];
  currentStep: number;
  onStepClick?: (index: number) => void;
  orientation?: 'horizontal' | 'vertical';
  className?: string;
}
```

### Variants
| Variant | Use case |
|---------|----------|
| `horizontal` | Top-of-page stepper |
| `vertical` | Sidebar stepper for complex flows |

### States per step
- **Completed** — green checkmark, clickable to revisit
- **Active** — highlighted circle, current step
- **Upcoming** — muted circle, disabled
- **Error** — red circle, indicates step with validation failure

### Accessibility
- `<ol>` with `role="list"` and `aria-label="Progress"`
- `aria-current="step"` on active step
- Screen reader announces current step number / total
- Error step announces with `role="alert"`

---

## 6. SearchBar

**Purpose:** Global search with autocomplete/result dropdown.

### Props
```typescript
interface SearchResult {
  id: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  href?: string;
  onSelect?: () => void;
}

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onClear?: () => void;
  loading?: boolean;
  results?: SearchResult[];
  onSearch?: (query: string) => void;
  variant?: 'default' | 'expanded';
  className?: string;
}
```

### States
- **Default** — empty with placeholder
- **Focused** — expanded input, optional results dropdown
- **Loading** — spinner inside input
- **HasResults** — dropdown with results list
- **NoResults** — "No results found" message
- **Error** — error state with retry option

### Accessibility
- `role="combobox"` with `aria-expanded`
- `aria-activedescendant` for result navigation
- Escape to close results, arrow keys to navigate
- `aria-label` on clear button

---

## 7. DropdownMenu

**Purpose:** Context menus, action menus, user menu.

### Props
```typescript
interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  separator?: boolean;
  destructive?: boolean;
}

interface DropdownMenuProps {
  trigger: ReactNode;
  items: MenuItem[];
  align?: 'start' | 'end';
  sideOffset?: number;
  className?: string;
}
```

### States
- **Closed** — trigger visible
- **Open** — menu visible with proper positioning
- **Item hover** — highlighted item
- **Item disabled** — reduced opacity

### Radix Primitive
Use `@radix-ui/react-dropdown-menu` for accessibility, keyboard navigation, and positioning.

### Accessibility
- `role="menu"` with `aria-orientation`
- Arrow key navigation, Enter/Space to select
- Escape to close
- Focus returns to trigger on close

---

## 8. ToastNotification

**Purpose:** Non-blocking notifications for success, error, warning, info states.

### Props
```typescript
interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastNotificationProps {
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
  duration?: number; // ms, 0 = persistent
  onDismiss?: () => void;
  action?: ToastAction;
}
```

### States
- **Entering** — slide + fade in
- **Visible** — auto-dismiss timer running
- **Exiting** — slide + fade out
- **Hovered** — pause auto-dismiss

### Radix Primitive
Use `@radix-ui/react-toast` for proper accessibility and animation.

### Accessibility
- `role="status"` and `aria-live="polite"` (or `aria-live="assertive"` for errors)
- Pause on hover for WCAG 2.2.1 compliance
- Focusable action buttons within toast

---

## 9. SkipToContent

**Purpose:** Keyboard-first skip navigation link — critical WCAG 2.4.1 compliance.

### Props
```typescript
interface SkipToContentProps {
  targetId?: string; // default: "main-content"
  label?: string;    // default: "Skip to content"
}
```

### Implementation
```tsx
<a
  href={`#${targetId}`}
  className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-toast focus:p-4 focus:bg-vf-bg focus:text-vf-text focus:rounded-lg focus:shadow-lg"
>
  {label}
</a>
```

### Priority
HIGH — this is a WCAG 2.4.1 Level A requirement and currently missing.
