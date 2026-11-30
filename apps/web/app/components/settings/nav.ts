/** Every settings page, grouped the way the settings home and sidebar list them. */
export const SETTINGS_GROUPS = [
	{
		label: "Account",
		pages: [
			{ to: "/settings/profile", label: "Profile", hint: "Your name and photo" },
			{ to: "/settings/email", label: "Email", hint: "The address you sign in with" },
			{ to: "/settings/plan", label: "Plan", hint: "What's included and your payments" },
		],
	},
	{
		label: "Security",
		pages: [
			{ to: "/settings/password", label: "Password", hint: "Choose a new password" },
			{ to: "/settings/two-step", label: "Two-step sign-in", hint: "Use a code from your phone to sign in" },
			{ to: "/settings/devices", label: "Devices", hint: "Where you're signed in" },
		],
	},
	{
		label: "Privacy",
		pages: [
			{ to: "/settings/sharing", label: "Sharing", hint: "Who can open your books" },
			{ to: "/settings/data", label: "Your data", hint: "Download a copy of your photos and books" },
			{ to: "/settings/delete-account", label: "Delete account", hint: "Permanently delete your account and photos", danger: true },
		],
	},
] as const;

export type SettingsPageLink = (typeof SETTINGS_GROUPS)[number]["pages"][number];
