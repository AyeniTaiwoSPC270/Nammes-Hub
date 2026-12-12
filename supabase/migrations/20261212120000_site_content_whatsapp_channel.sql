-- The association now runs a WhatsApp channel (broadcast-only, exco posts, no replies) alongside the
-- WhatsApp community group it already had. They are two different things wearing the same name, so they
-- are two columns: the group is chat.whatsapp.com/..., the channel is whatsapp.com/channel/<id>. An admin
-- pasting one into the other's field sends students somewhere that will never accept them, and nothing on
-- either page would look broken.
--
-- The column is seeded rather than left blank because the link is already public and a rebuild from
-- history + migrations has to reproduce the page the students are actually using.
alter table public.site_content add column if not exists whatsapp_channel_url text;

update public.site_content
   set whatsapp_channel_url = 'https://whatsapp.com/channel/0029Vb9bKtTICVfn0nuQgs0o'
 where id = 1
   and whatsapp_channel_url is null;
