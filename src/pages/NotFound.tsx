import { ThemedButton } from '@/components/ui/ThemedButton';
import { ThemedCard } from '@/components/ui/ThemedCard';
import { Home, SearchX } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

/** A plain recovery message: what happened and one way back. */
const NotFound = () => {
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <ThemedCard className="w-full max-w-md p-8 text-center">
        <div className="mb-6 flex justify-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <SearchX className="h-6 w-6 text-muted-foreground" aria-hidden />
          </div>
        </div>
        <h1 className="mb-2 text-2xl font-bold text-foreground">Page not found</h1>
        <p className="mb-8 text-muted-foreground">
          The address may be mistyped, or the page may have moved. Nothing in your account has
          changed.
        </p>
        <ThemedButton onClick={() => navigate('/')} className="w-full gap-2">
          <Home className="h-4 w-4" aria-hidden />
          Go to home page
        </ThemedButton>
      </ThemedCard>
    </div>
  );
};

export default NotFound;
