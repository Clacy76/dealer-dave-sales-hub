import {createFileRoute,notFound} from '@tanstack/react-router';
import {WebsiteEmbedChat} from '@/components/dave/WebsiteEmbedChat';
import {websiteEmbedContext} from '@/lib/dave/website-embed.functions';
import {websiteEmbed} from '@/lib/dave/website-embed';
/** Reviewed dealer website embed. Unknown stores 404 and cannot be framed (see start.ts). */
export const Route=createFileRoute('/embed/$slug')({
 loader:async({params})=>{if(!websiteEmbed(params.slug))throw notFound();return websiteEmbedContext({data:{slug:params.slug}});},
 head:({params})=>{const n=websiteEmbed(params.slug)?.dealerName??'Dealership';const t=`${n} · D.A.I.V.E.`;return {meta:[{title:t},{name:'description',content:`${n} inventory chat with optional consented team follow-up.`},{property:'og:title',content:t},{property:'og:description',content:`${n} first-party dealership chat.`},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'},{name:'robots',content:'noindex, nofollow'},{name:'referrer',content:'no-referrer'}]};},
 notFoundComponent:()=><main className="p-6">This dealership chat isn’t available.</main>,
 component:()=>{const {slug}=Route.useParams();const embed=websiteEmbed(slug);return embed?<WebsiteEmbedChat embed={embed} context={Route.useLoaderData()}/>:null;},
});
