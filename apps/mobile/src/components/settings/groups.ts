import type { Href } from 'expo-router'
import type { Visibility } from '@photos/types'

/** Every settings screen, grouped the way the account tab lists them. Mirrors the web's settings nav. */
export const SETTINGS_GROUPS: { label: string; pages: { to: Href; label: string; hint: string; danger?: boolean }[] }[] = [
  {
    label: 'Account',
    pages: [
      { to: '/settings/profile', label: 'Profile', hint: 'Your name and photo' },
      { to: '/settings/email', label: 'Email', hint: 'The address you sign in with' },
      { to: '/settings/plan', label: 'Plan', hint: "What's included and your payments" },
    ],
  },
  {
    label: 'Security',
    pages: [
      { to: '/settings/password', label: 'Password', hint: 'Choose a new password' },
      { to: '/settings/two-step', label: 'Two-step sign-in', hint: 'Use a code from your phone to sign in' },
      { to: '/settings/devices', label: 'Devices', hint: "Where you're signed in" },
    ],
  },
  {
    label: 'Privacy',
    pages: [
      { to: '/settings/sharing', label: 'Sharing', hint: 'Who can open your books' },
      { to: '/settings/data', label: 'Your data', hint: "Download a copy of your photos and books" },
      { to: '/settings/delete-account', label: 'Delete account', hint: 'Permanently delete your account and photos', danger: true },
    ],
  },
]

export const VISIBILITY: { value: Visibility; label: string; hint: string }[] = [
  { value: 'private', label: 'Only me', hint: 'Nobody else can open new books until you share them.' },
  { value: 'shared', label: 'Anyone with the link', hint: 'Anyone you send the link to can open new books.' },
  { value: 'public', label: 'Public', hint: 'New books appear on Explore for everyone.' },
]
