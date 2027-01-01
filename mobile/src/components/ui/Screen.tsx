import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  children: ReactNode;
  // Leaves room for the status bar. Needed on screens with no header bar of their own, such as login.
  top?: boolean;
  // A screen that scrolls (the default), or a fixed layout that fills the screen.
  scroll?: boolean;
  // Centres the content vertically when it is shorter than the screen, like the sign-in screen. Long content just scrolls.
  centered?: boolean;
  testID?: string;
};

// The frame every screen sits in: the screen background, 20 dp of side padding, and room for the gesture bar at the bottom.
export function Screen({ children, top = false, scroll = true, centered = false, testID }: Props) {
  const insets = useSafeAreaInsets();
  const padding = { paddingTop: (top ? insets.top : 0) + 16, paddingBottom: insets.bottom + 32 };
  // The app draws edge to edge, so Android no longer shrinks the window when the keyboard opens (`adjustResize` has no
  // effect). This view does it instead: it pads its bottom by the keyboard height, so the ScrollView shrinks and can
  // scroll the focused field into view.
  if (!scroll) {
    return (
      <KeyboardAvoidingView behavior="padding" className="flex-1 bg-canvas">
        <View testID={testID} className="flex-1 gap-6 px-5" style={padding}>
          {children}
        </View>
      </KeyboardAvoidingView>
    );
  }
  return (
    <KeyboardAvoidingView behavior="padding" className="flex-1 bg-canvas">
      <ScrollView
        testID={testID}
        className="flex-1"
        contentContainerClassName="gap-6 px-5"
        contentContainerStyle={[padding, centered && { flexGrow: 1, justifyContent: 'center' }]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
