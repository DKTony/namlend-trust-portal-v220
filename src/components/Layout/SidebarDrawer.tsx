import * as Dialog from '@radix-ui/react-dialog';
import { Menu, X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';

// A new route may still be loading when Radix releases the focus trap. Focus
// the page title while waiting and never move focus once the user has moved it.
function focusDestination() {
  const root = document.getElementById('root') ?? document.body;
  const focusHeading = (heading: HTMLElement) => {
    heading.tabIndex = -1;
    heading.focus();
  };
  // Suspense keeps the previous route mounted under display: none while
  // the next chunk loads. A hidden heading cannot receive focus.
  const findHeading = () =>
    Array.from(root.querySelectorAll<HTMLElement>('main h1, main h2, main h3')).find(
      (node) => node.checkVisibility?.() !== false
    );
  const heading = findHeading();
  if (heading) {
    focusHeading(heading);
    return;
  }

  const title = root.querySelector<HTMLElement>('header h1');
  if (title) focusHeading(title);
  const observer = new MutationObserver(() => {
    if (document.activeElement !== title && document.activeElement !== document.body) {
      stop();
      return;
    }
    const destination = findHeading();
    if (destination) {
      stop();
      focusHeading(destination);
    }
  });
  const stop = () => {
    observer.disconnect();
    window.clearTimeout(timer);
  };
  const timer = window.setTimeout(stop, 5000);
  observer.observe(root, { childList: true, subtree: true });
}

interface SidebarDrawerProps {
  children: (onSelect: () => void) => ReactNode;
}

/** The drawer owns its open state so changing to a rail always dismisses it. */
export function SidebarDrawer({ children }: SidebarDrawerProps) {
  const [open, setOpen] = useState(false);
  const navigating = useRef(false);

  const selectDestination = () => {
    navigating.current = true;
    setOpen(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        type="button"
        className="fixed left-3 top-3 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        data-testid="sidebar-trigger"
        aria-label="Open navigation"
      >
        <Menu size={20} aria-hidden />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay
          className="fixed inset-0 z-[65] bg-foreground/40 backdrop-blur-sm motion-safe:animate-in motion-safe:fade-in"
          data-testid="sidebar-backdrop"
        />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-3 left-3 z-[70] flex w-[min(20rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl motion-safe:animate-in motion-safe:slide-in-from-left-4"
          data-testid="sidebar-drawer"
          onCloseAutoFocus={(event) => {
            if (!navigating.current) return;
            navigating.current = false;
            event.preventDefault();
            focusDestination();
          }}
        >
          <Dialog.Title className="sr-only">Navigation</Dialog.Title>
          <Dialog.Close
            className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            data-testid="sidebar-close"
            aria-label="Close navigation"
          >
            <X size={20} aria-hidden />
          </Dialog.Close>
          {children(selectDestination)}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
