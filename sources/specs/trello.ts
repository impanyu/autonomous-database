import type {SourceSpec,FieldSpec} from '../spec';
// Trello, studied 2026-12-22 from the documentation only (developer.atlassian.com/cloud/trello/guides/rest-api:
// api-introduction, authorization, rate-limits, nested-resources, object-definitions; the Boards reference): there
// was no account to ask, so the live check has never run. The reference of members/{id}/boards could not be read in
// full: its filter values are those the nested-resources guide gives. A per-user source: each user connects their own
// Trello with an API key and a token.
const time=(name:string,means:string):FieldSpec=>({name,means,unit:'ISO 8601, UTC',type:'date'});
const id=(name:string,means:string):FieldSpec=>({name,means,type:'id'});
const s=(name:string,means:string):FieldSpec=>({name,means,type:'string'});
export const trelloSpec:SourceSpec={
 id:'trello',name:'Trello',publisher:'Atlassian',firstHand:true,
 homepage:'https://trello.com',docs:'https://developer.atlassian.com/cloud/trello/rest/',base:'https://api.trello.com/1',
 terms:{licence:'The user\'s own account data, under the Atlassian Developer Terms and the user\'s own agreement with Atlassian',use:'The data belongs to the user who connected it and is read with a token they allowed; it is theirs alone to see. Cards name people (their members): the account holder answers for how that is used. Read-only: nothing here creates or changes a card.',attribution:'Not required for one\'s own data.'},
 access:{auth:'key',keyEnv:'TRELLO_KEY_AND_TOKEN',perUser:true,paceMs:150,
  rateLimit:'300 requests in 10 seconds for an API key and 100 for a token; over it is HTTP 429.',
  notes:'The secret of a connection is "<API key>:<token>": the API key of a Power-Up the user made (trello.com/power-ups/admin), a colon, and a token they allowed for it — a token for reading only (scope read) is enough. Both are sent in the header Authorization: OAuth oauth_consumer_key="…", oauth_token="…", never in the address. No settings. Everything here is read; nothing is written. When a card was made is read from its id, which begins with that moment.'},
 updates:'Live: each request reads the account as it is at that moment.',
 coverage:'The boards the token\'s user can see, and their cards with the list each is in, its members, labels and due day. Checklists, comments, attachments and custom fields are not read.',
 operations:{
  boards:{means:'The boards of the account: name, whether it is closed, when it was last used.',params:{state:{type:'string',means:'Open boards (the default), closed ones, or both.',values:['open','closed','all']}},
   returns:{shape:'records',fields:[id('id','Id of the board'),s('name','Its name'),s('description','What it says of itself'),{name:'closed',means:'true for a closed board'},{name:'starred',means:'true when its user starred it'},id('workspace_id','Id of the Workspace it belongs to'),time('last_activity_at','When something last happened on it'),time('created_at','When it was made (from its id)'),{name:'url',means:'Its page',type:'url'}]},
   examples:[{args:{},finds:'The open boards of the account.'}]},
  cards:{means:'Cards, board by board: what each is, the list it is in, who is on it, its labels, when it is due and whether that is done.',
   params:{board:{type:'string',means:'Only the cards of this board, by its id. Default: every open board.',example:'5f1e8c2a9b3d4e0012345678'},state:{type:'string',means:'Cards not archived (the default), archived ones, or both.',values:['open','closed','all']},count:{type:'integer',means:'How many (default 1,000, up to 50,000). Each 1,000 of a board is one request, and each board one more for its lists.'}},
   returns:{shape:'records',paging:'1,000 a request (limit); the cards made before the oldest of a full page are asked with before=<its id>',fields:[id('id','Id of the card'),s('name','What it is, in a line'),s('description','Its text'),s('list','The list (column) it is in'),id('list_id','Id of that list'),s('board','Its board'),id('board_id','Id of its board'),s('members','Who is on it, comma-separated'),
    s('labels','Its labels by name — by colour where one has no name — comma-separated'),{name:'archived',means:'true for an archived card'},time('start_at','When it starts'),time('due_at','When it is due'),{name:'due_done',means:'true when its due day was ticked off'},s('state','Done when the due day was ticked off; empty otherwise — Trello has no other mark of done than the list a card is in'),
    {name:'number',means:'Its number on the board',type:'number'},time('created_at','When it was made (from its id)'),time('updated_at','When something last happened on it'),{name:'url',means:'Its page',type:'url'}]},
   examples:[{args:{},finds:'The first 1,000 cards of the open boards.'},{args:{board:'5f1e8c2a9b3d4e0012345678',state:'all',count:20000},finds:'Every card of one board, archived ones too.'}],
   pitfalls:['Whether a card is done is, on most boards, only a matter of the list it is in: read list, not state.','A card with no due day has no state at all.','An account with many boards takes two requests a board at least.']},
 },
 check:{operation:'boards',args:{state:'all'},expect:{minRows:1,fields:['id','name']}},
};
