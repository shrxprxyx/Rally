import { Redirect } from 'expo-router';
import { routeFor } from '../src/lib/routes';
import { useAuth } from '../src/providers/AuthProvider';

// The front door: it opens the app on the screen that matches the person's state. After that, the root layout moves them
// when the state changes. The layout's guards make sure nobody can get anywhere else.
export default function Index() {
  const { status, role } = useAuth();
  return <Redirect href={routeFor(status, role)} />;
}
