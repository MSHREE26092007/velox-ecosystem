-- Bulk & corporate quote requests, sent from the /bulk-orders page into the owner's Support inbox.
alter table public.support_messages drop constraint if exists support_messages_topic_check;
alter table public.support_messages add constraint support_messages_topic_check
  check (topic in ('order', 'card', 'account', 'privacy', 'complaint', 'other', 'bulk'));

alter table public.support_messages
  add column if not exists company text check (company is null or char_length(company) between 2 and 120),
  add column if not exists card_count integer check (card_count is null or card_count between 1 and 100000),
  add column if not exists card_type text check (card_type is null or card_type in ('standard', 'custom', 'unsure')),
  add column if not exists delivery_city text check (delivery_city is null or char_length(delivery_city) between 2 and 80),
  add column if not exists delivery_pin text check (delivery_pin is null or delivery_pin ~ '^[1-9][0-9]{5}$'),
  add column if not exists needed_by date;

-- A quote request may come without a message; every other topic still needs one of 10 or more characters.
alter table public.support_messages alter column message drop not null;
alter table public.support_messages drop constraint if exists support_messages_message_check;
alter table public.support_messages add constraint support_messages_message_check
  check (message is null or char_length(message) between 1 and 2000);
alter table public.support_messages drop constraint if exists support_messages_message_required;
alter table public.support_messages add constraint support_messages_message_required
  check (topic = 'bulk' or (message is not null and char_length(message) >= 10));

-- A quote request needs the details to quote on.
alter table public.support_messages drop constraint if exists support_messages_bulk_details;
alter table public.support_messages add constraint support_messages_bulk_details
  check (topic <> 'bulk' or (company is not null and card_count is not null and card_type is not null
                             and delivery_city is not null and delivery_pin is not null));
