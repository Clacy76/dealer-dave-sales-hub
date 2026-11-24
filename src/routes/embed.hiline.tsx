import {createFileRoute} from '@tanstack/react-router';
import {WebsiteEmbedChat} from '@/components/dave/WebsiteEmbedChat';
import {hilineWebsiteContext} from '@/lib/dave/website-embed.functions';
import {websiteEmbed} from '@/lib/dave/website-embed';
/** Legacy Hi Line URL loaded by the installed launcher; same shared embed as /embed/$slug. */
export const Route=createFileRoute('/embed/hiline')({
 loader:()=>hilineWebsiteContext(),
 head:()=>({meta:[{title:'Hi Line Motors · D.A.I.V.E.'},{name:'description',content:'Hi Line Motors dealership inventory chat with optional consented team follow-up.'},{property:'og:title',content:'Hi Line Motors · D.A.I.V.E.'},{property:'og:description',content:'Hi Line Motors first-party dealership chat.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'},{name:'robots',content:'noindex, nofollow'},{name:'referrer',content:'no-referrer'}]}),
 component:()=>{const embed=websiteEmbed('hiline');return embed?<WebsiteEmbedChat embed={embed} context={Route.useLoaderData()}/>:null;},
});
