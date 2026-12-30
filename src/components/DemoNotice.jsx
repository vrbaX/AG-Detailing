export default function DemoNotice({ account = false, inquiry = false }) {
  return (
    <div className="demo-notice">
      <strong>Demo · </strong>
      {account
        ? 'Použijte vlastní testovací e-mail, smyšlené jméno a jedinečné heslo. Účet se ukládá do Supabase.'
        : inquiry ? 'Zadejte pouze smyšlené údaje. Poptávka se uloží pro testování a nikdo vám nezavolá.'
        : 'Zadejte pouze smyšlené údaje. Žádost se uloží pro testování. Termín nevznikne a nikdo vám nezavolá.'}
      <details>
        <summary>Jak se používají údaje</summary>
        <p>Cloudflare zajišťuje provoz webu. Supabase ověřuje přihlášení a ukládá účty, vozidla a žádosti včetně kontaktních údajů a poznámek. Obě služby mohou zpracovávat IP adresu a údaje o připojení.</p>
        <p>Správci mají přístup k profilům, zakázkám a firemním poptávkám. Zaměstnanci vidí údaje u přidělených zakázek a volných potvrzených termínů. Přihlašovací údaje relace prohlížeč ukládá v rámci karty.</p>
        <p>Odhlášení nesmaže uložené údaje. Pro smazání kontaktujte správce, který vám poskytl přístup k ukázce. Nemáte-li na správce kontakt, prohlédněte si web bez odesílání formulářů.</p>
      </details>
    </div>
  )
}
