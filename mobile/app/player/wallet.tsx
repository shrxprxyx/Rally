import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge, Button, Card, EmptyView, ErrorView, Icon, LoadingView, ChipRow, Notice, Text, errorMessage } from '../../src/components/ui';
import { useTopUp, useWallet } from '../../src/hooks/useWallet';
import { formatDateTime, formatRupees } from '../../src/lib/format';
import { TOP_UP_AMOUNTS, type WalletEntry, entryLabel, isCredit, signedAmount, topUpOptions } from '../../src/lib/wallet';
import { useTheme } from '../../src/theme/ThemeProvider';

// BKG-5: the wallet. The balance, adding simulated money, and every payment and refund, newest first. Nothing here is real money,
// and the screen says so.
export default function Wallet() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const wallet = useWallet();
  const topUp = useTopUp();
  const [amount, setAmount] = useState(String(TOP_UP_AMOUNTS[1]));
  const [added, setAdded] = useState<number>();

  // The balance can change while the tab is out of sight (a booking made, a refund paid), so look again when it comes back.
  // The first focus is the first load, which the query is already doing.
  const first = useRef(true);
  const { refetch } = wallet;
  useFocusEffect(
    useCallback(() => {
      if (first.current) first.current = false;
      else void refetch();
    }, [refetch]),
  );

  const entries = useMemo(() => wallet.data?.pages.flatMap((page) => page.items) ?? [], [wallet.data]);
  const balance = wallet.data?.pages[0]?.balancePaise;

  async function addMoney() {
    const paise = Number(amount);
    setAdded(undefined);
    try {
      await topUp.mutateAsync(paise);
      setAdded(paise);
    } catch {
      // The error is shown from topUp.error below.
    }
  }

  const header = (
    <View className="gap-4 pb-2">
      <Text variant="title" accessibilityRole="header">
        Wallet
      </Text>
      <Card>
        <View className="flex-row items-center justify-between">
          <Text tone="muted">Balance</Text>
          <Badge label="Simulated payment" tone="info" />
        </View>
        <Text variant="display" accessibilityLabel={balance === undefined ? 'Balance loading' : `Balance ${formatRupees(balance)}`}>
          {balance === undefined ? ' ' : formatRupees(balance)}
        </Text>
        <Text variant="caption" tone="muted">
          This is pretend money for trying out Rally. No real payment is made.
        </Text>
      </Card>
      <Card>
        <Text variant="heading">Add money</Text>
        <ChipRow accessibilityLabel="Amount to add" options={topUpOptions} value={amount} onChange={(value) => { setAmount(value); setAdded(undefined); }} />
        {topUp.isError ? <Notice message={errorMessage(topUp.error)} /> : null}
        {added !== undefined ? <Notice tone="info" message={`${formatRupees(added)} added. This is a simulated payment.`} /> : null}
        <Button title={`Add ${formatRupees(Number(amount))}`} icon="plus" onPress={() => void addMoney()} loading={topUp.isPending} />
      </Card>
      <Text variant="heading">History</Text>
    </View>
  );

  let body: React.ReactElement | null = null;
  if (wallet.isPending) body = <LoadingView label="Loading your wallet" />;
  else if (wallet.isError && entries.length === 0) body = <ErrorView error={wallet.error} onRetry={() => void wallet.refetch()} />;

  return (
    <FlatList
      className="flex-1 bg-canvas"
      contentContainerClassName="gap-3 px-5"
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: 32 }}
      data={body ? [] : entries}
      keyExtractor={(entry) => entry.id}
      renderItem={({ item }) => <EntryRow entry={item} />}
      ListHeaderComponent={header}
      ListEmptyComponent={body ?? <EmptyView icon="credit-card" title="No activity yet" message="Money you add, and your booking payments and refunds, will show here." />}
      ListFooterComponent={
        wallet.isFetchingNextPage ? (
          <View className="py-4">
            <ActivityIndicator color={colors.fg} />
          </View>
        ) : wallet.isFetchNextPageError ? (
          <ErrorView error={wallet.error} onRetry={() => void wallet.fetchNextPage()} />
        ) : undefined
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (wallet.hasNextPage && !wallet.isFetchingNextPage && !wallet.isFetchNextPageError) void wallet.fetchNextPage();
      }}
      refreshControl={<RefreshControl refreshing={wallet.isRefetching && !wallet.isFetchingNextPage} onRefresh={() => void wallet.refetch()} tintColor={colors.fg} />}
      keyboardShouldPersistTaps="handled"
    />
  );
}

// One line of the history: what it was, when, and the amount with its sign. The sign and the words carry the meaning, so it reads
// without colour.
function EntryRow({ entry }: { entry: WalletEntry }) {
  const credit = isCredit(entry.type);
  return (
    <Card accessibilityLabel={`${entryLabel(entry.type)}, ${credit ? 'in' : 'out'} ${formatRupees(entry.amountPaise)}, ${formatDateTime(entry.createdAt)}`}>
      <View className="flex-row items-center gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-full bg-brand-soft">
          <Icon name={credit ? 'arrow-down-left' : 'arrow-up-right'} size={18} tone="brandSoftFg" />
        </View>
        <View className="flex-1">
          <Text variant="label">{entryLabel(entry.type)}</Text>
          <Text variant="caption" tone="muted">
            {formatDateTime(entry.createdAt)}
          </Text>
        </View>
        <Text variant="label">{signedAmount(entry)}</Text>
      </View>
    </Card>
  );
}
