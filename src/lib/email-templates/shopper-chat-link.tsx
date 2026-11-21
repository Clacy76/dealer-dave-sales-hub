import * as React from 'react';
import { Body, Button, Container, Head, Heading, Html, Preview, Text } from '@react-email/components';
import type { TemplateEntry } from './registry';
const main={backgroundColor:'#ffffff',fontFamily:'Barlow, Arial, sans-serif'};
const container={padding:'28px 24px',maxWidth:'520px'};
function ShopperChatLink({url}: {url?:string}) {
  return <Html lang="en"><Head/><Preview>Your requested D.A.I.V.E. conversation link</Preview><Body style={main}><Container style={container}><Heading>DealerIQ · My Chats</Heading><Text>You requested a link to your saved D.A.I.V.E. conversation. Verify this same email to view it privately.</Text>{url&&<Button href={url}>Open My Chats</Button>}<Text>This link contains no transcript or sign-in credential. It does not subscribe you to marketing or request dealership follow-up.</Text></Container></Body></Html>;
}
export const template={component:ShopperChatLink,subject:'Your requested D.A.I.V.E. conversation',displayName:'Shopper conversation link',previewData:{url:'https://newlook.dealeriq.co/my-chats'}} satisfies TemplateEntry;