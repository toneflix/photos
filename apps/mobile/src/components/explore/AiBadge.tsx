import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Text } from '@/components/ui'
import { colors, fonts } from '@/theme'

/** A small label for photos made with AI. `overlay` sits it on top of a photo. */
export function AiBadge({ label = 'AI generated', overlay = false }: { label?: string; overlay?: boolean }) {
  const color = overlay ? colors.white : colors.ink700

  return (
    <View style={[styles.badge, overlay ? styles.overlay : styles.plain]}>
      <Ionicons name="sparkles" size={11} color={color} />
      <Text style={[styles.label, { color }]}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  overlay: { backgroundColor: 'rgba(0,0,0,0.6)' },
  plain: { backgroundColor: colors.surface100 },
  label: { fontFamily: fonts.semibold, fontSize: 11 },
})
