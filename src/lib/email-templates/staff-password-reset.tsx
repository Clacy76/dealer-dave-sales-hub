import * as React from 'react'
import { Body, Button, Container, Head, Heading, Html, Preview, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Props { resetUrl?: string; isRecoveryAddress?: boolean }

const StaffPasswordReset = ({ resetUrl, isRecoveryAddress }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Reset your DealerIQ password</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={brand}>DealerIQ Platform</Text>
        <Heading style={h1}>Reset your password</Heading>
        <Text style={text}>{isRecoveryAddress ? 'This address is saved as the recovery email for a DealerIQ staff account. ' : ''}Someone asked to reset the password. Click the button, then choose a new password.</Text>
        <Button style={button} href={resetUrl}>Reset password</Button>
        <Text style={footer}>The link works once. If you didn't ask for this, you can ignore this email.</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: StaffPasswordReset,
  subject: 'Reset your DealerIQ password',
  displayName: 'Staff password reset',
  previewData: { resetUrl: 'https://newlook.dealeriq.co/auth/confirm?token_hash=example&type=recovery&next=%2Freset-password', isRecoveryAddress: true },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Barlow, Arial, sans-serif' }
const container = { padding: '28px 24px', maxWidth: '520px' }
const brand = { fontSize: '13px', fontWeight: 700, color: '#1d6fe0', letterSpacing: '0.08em', textTransform: 'uppercase' as const }
const h1 = { fontSize: '22px', fontWeight: 700, color: '#0f172a', margin: '12px 0' }
const text = { fontSize: '15px', color: '#334155', lineHeight: '1.5' }
const button = { backgroundColor: '#1d6fe0', color: '#ffffff', borderRadius: '8px', padding: '12px 20px', fontWeight: 600, textDecoration: 'none' }
const footer = { fontSize: '12px', color: '#64748b', marginTop: '24px' }
