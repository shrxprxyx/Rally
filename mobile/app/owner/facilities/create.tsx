import { useRouter } from 'expo-router';
import { FacilityForm } from '../../../src/components/FacilityForm';
import { Button, Screen, Text, errorMessage } from '../../../src/components/ui';
import { useCreateFacility } from '../../../src/hooks/useFacilities';

// OWN-1: register a facility. It starts in review, and the next step is its courts.
export default function CreateFacility() {
  const router = useRouter();
  const create = useCreateFacility();
  return (
    <Screen top>
      <Button title="Back to facilities" variant="ghost" icon="arrow-left" onPress={() => router.replace('/owner/facilities')} />
      <Text variant="title" accessibilityRole="header">
        New facility
      </Text>
      <Text tone="muted">Tell us where your courts are. Rally checks every facility before players can see it.</Text>
      <FacilityForm
        submitLabel="Register facility"
        busy={create.isPending}
        error={create.isError ? errorMessage(create.error) : undefined}
        onSubmit={(input) => create.mutate(input, { onSuccess: (facility) => router.replace({ pathname: '/owner/facilities/[id]', params: { id: facility.id } }) })}
      />
    </Screen>
  );
}
