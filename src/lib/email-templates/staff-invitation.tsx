import * as React from 'react'
import { Body, Button, Container, Head, Heading, Html, Preview, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Props { dealershipName?: string; roleLabel?: string; inviteUrl?: string; inviterName?: string }

const StaffInvitation = ({ dealershipName, roleLabel, inviteUrl, inviterName }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{`You're invited to join ${dealershipName ?? 'your dealership'} on DealerIQ`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={brand}>DealerIQ Platform</Text>
        <Heading style={h1}>You're invited to {dealershipName ?? 'your dealership'}</Heading>
        <Text style={text}>{inviterName ? `${inviterName} invited you` : 'You have been invited'} to join the team on DealerIQ{roleLabel ? ` as ${roleLabel}` : ''}.</Text>
        <Text style={text}>Tap the button, create your account (or sign in) with this email address, then tap Accept.</Text>
        {inviteUrl && <Button href={inviteUrl} style={button}>Accept invitation</Button>}
        {inviteUrl && <Text style={small}>Or open this link: {inviteUrl}</Text>}
        <Text style={small}>This invitation only works for the email address it was sent to. If you weren't expecting it, you can ignore this email.</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: StaffInvitation,
  subject: (d: Record<string, any>) => `You're invited to join ${d['dealershipName'] ?? 'your dealership'} on DealerIQ`,
  displayName: 'Staff invitation',
  previewData: { dealershipName: 'HiLine Motors', roleLabel: 'Salesperson', inviterName: 'Will', inviteUrl: 'https://newlook.dealeriq.co/invite/example' },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Barlow, Arial, sans-serif' }
const container = { padding: '28px 24px', maxWidth: '520px' }
const brand = { color: '#182331', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' as const, fontSize: '12px' }
const h1 = { color: '#182331', fontFamily: 'Archivo, Arial, sans-serif', fontSize: '22px', margin: '12px 0' }
const text = { color: '#333d4a', fontSize: '15px', lineHeight: '1.55' }
const small = { color: '#6b7684', fontSize: '12px', lineHeight: '1.5', wordBreak: 'break-all' as const }
const button = { backgroundColor: '#1d6fe0', color: '#ffffff', padding: '12px 22px', borderRadius: '8px', fontWeight: 600, textDecoration: 'none' }
