import { useState } from 'react'
import { StyleSheet } from 'react-native'
import { Link } from 'expo-router'
import { useRequest } from 'alova/client'
import { AuthFrame } from '@/components/AuthFrame'
import { Button, Callout, Field, Input, Text } from '@/components/ui'
import { api } from '@/lib/api'
import { openDocumentLink } from '@/lib/documents'
import { FormProblem } from '@/lib/forms'
import { useLimits } from '@/lib/limits'
import { session } from '@/lib/session'

export default function SignUp() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const register = useRequest((form: { name: string; email: string; password: string }) => api.auth.register(form), { immediate: false })
  const problem = FormProblem.from(register.error)
  const { registrationOpen } = useLimits()

  const submit = async () => {
    const { data } = await register.send({ name: name.trim(), email: email.trim(), password })

    await session.signIn(data)
  }

  return (
    <AuthFrame
      title="Join Toneflix Photos"
      subtitle={
        <>
          Already have an account?{' '}
          <Link href="/signin" replace>
            <Text variant="link">Sign in</Text>
          </Link>
        </>
      }
    >
      {!registrationOpen ? (
        <Callout>We're not accepting new sign-ups right now. If you already have an account, please sign in.</Callout>
      ) : (
        <>
          {problem.summary ? <Callout>{problem.summary}</Callout> : null}
          <Field label="Your name" error={problem.fields.name}>
            <Input value={name} onChangeText={setName} invalid={!!problem.fields.name} autoComplete="name" textContentType="name" autoFocus />
          </Field>
          <Field label="Email" error={problem.fields.email}>
            <Input
              value={email}
              onChangeText={setEmail}
              invalid={!!problem.fields.email}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
            />
          </Field>
          <Field label="Password" error={problem.fields.password} hint="Use at least 8 characters.">
            <Input
              value={password}
              onChangeText={setPassword}
              invalid={!!problem.fields.password}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="go"
              onSubmitEditing={() => submit().catch(() => undefined)}
            />
          </Field>
          <Button
            title={register.loading ? 'Creating your account…' : 'Create account'}
            size="lg"
            loading={register.loading}
            onPress={() => submit().catch(() => undefined)}
          />
          <Text variant="muted" style={styles.agree}>
            By creating an account you agree to the{' '}
            <Text variant="link" onPress={() => openDocumentLink('/terms')}>
              terms of use
            </Text>{' '}
            and{' '}
            <Text variant="link" onPress={() => openDocumentLink('/privacy')}>
              privacy policy
            </Text>
            .
          </Text>
        </>
      )}
    </AuthFrame>
  )
}

const styles = StyleSheet.create({
  agree: { textAlign: 'center' },
})
