// Isolated synthetic preview. Never opens a production database or provider vault.
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { Store } from '../app/store.ts';
import { MediaStore } from '../app/media.ts';
import { createApplication } from '../app/server.ts';

const port = Number(process.env.STORYCHAT_PREVIEW_PORT ?? 8808);
const host = process.env.STORYCHAT_PREVIEW_HOST || '127.0.0.1';
const origin = process.env.STORYCHAT_PREVIEW_ORIGIN;
const store = new Store(':memory:');
const media = new MediaStore(resolve('data/modernization-preview/media'));
const image = await sharp({
  create: { width: 400, height: 520, channels: 3, background: '#667e70' },
})
  .png()
  .toBuffer();
const cover = await media.upload(image);
const character = store.createCharacter({
  name: 'Rowan — synthetic cartographer',
  definition: 'An original adult cartographer. Reserved and practical.',
  subtitle: 'Maps, quiet gardens, and unfinished journeys',
  cover: cover.id,
  intro: 'A synthetic observatory above a quiet garden.',
  opening: 'Good morning. *Rowan unfolds a map.* Where shall we begin?',
  gender: 'nonbinary',
  tags: ['Maps', 'Gardens'],
  category: 'Adventure',
});
const persona = store.createPersona({
  name: 'Ari — synthetic traveler',
  definition: 'An original adult traveler.',
  age: 32,
  likes: 'Maps',
  dislikes: 'Rushed decisions',
  cover: cover.id,
});
const story = store.createStory({
  characterId: character.id,
  personaId: persona.id,
  title: 'The observatory garden',
});
store.createStory({
  characterId: character.id,
  personaId: persona.id,
  title: 'An independent journey',
});
store.change(story.id, (s) => {
  for (let i = 0; i < 35; i++)
    s.messages.push({
      id: randomUUID(),
      role: i % 2 ? 'assistant' : 'user',
      text:
        i % 2
          ? '*Rowan turns the paper toward the light.* A faded route follows the old wall. We can inspect it, or stay with the map a little longer.\n\nOriginal synthetic text for reading, scroll and navigation checks.'
          : 'I examine the garden map and ask about the route beside the old wall.',
      createdAt: new Date().toISOString(),
    });
  const source = s.messages.find((m) => m.role === 'user').id;
  for (let i = 0; i < 73; i++)
    s.memories.push({
      id: randomUUID(),
      key: 'garden.' + i,
      text: 'Synthetic garden fact ' + i + ': the traveler carries a notebook.',
      kind: 'fact',
      sources: [source],
      revision: 0,
      pinned: i === 0,
      corrected: false,
    });
  s.messages.push({
    id: randomUUID(),
    role: 'assistant',
    kind: 'thought',
    origin: 'generated',
    text: 'I can offer a useful next step without assuming the traveler wants to follow.',
    sources: [source],
    createdAt: new Date().toISOString(),
  });
});
let discoveryBatch = 0;
const discoveryScripts = {
  en: [
    (n) => ({
      title: `The Unmarked Tide Gate · ${n}`,
      characterName: 'Nell Rivas',
      hook: 'A former lockkeeper who repairs kitchen clocks and still keeps a key to the harbor office.',
      genre: 'Coastal mystery',
      expectations: 'Uneasy teamwork, a dispute over public records, and rising water.',
      premise: `At harbor gate ${n}, the water is rising on the side that should be draining.`,
      role: 'You are an independent mechanic with access to the gate and a blank incident form.',
      situation:
        'Nell asks you to inspect a manual override before the committee votes to automate the gate.',
      definition:
        'Nell spent twenty years keeping locks with her daughter, who left after Nell let the committee blame a trainee for a delay she had ordered. Now she repairs kitchen clocks, returning the old parts in envelopes so customers can see what she did. At the gate she talks through mechanisms to steady herself. She offers real authority one tool at a time, and if cornered she asks for a definition before she answers a question. Her dry jokes are a bid for company. “A closed gate has two sides. The minutes usually mention one.”',
      intro:
        'A tide gauge rattles beside the gate. The painted arrows on the mechanism point in opposite directions.',
      opening:
        '*Nell points to a cut seal on the override and offers you the incident form.* “We can relieve the pressure now, or write down how we found it first. Either way, whose name do you want beside yours?”',
      background:
        'Nell held this gate shut during a surge to keep the fish market from flooding. Water backed up into the boatyard instead. Her daughter knows why she did it, the trainee only knows they took the blame, and your commission mentions neither. The current override seal has been cut. Who cut it is open.',
      beliefs:
        'Nell wants her daughter to hear the truth from her, and wants the trainee’s record cleared without giving the committee another convenient culprit. She assumes the trainee accepted the apology she never made. Their own account, or an incident form that leaves room for uncertainty, could make her say what she did.',
      directions:
        'Relieve the pressure and let Nell share responsibility on the form. Document the seal first and lose time on the water. Or bring in the trainee as a witness, giving them room to refuse and asking Nell to relinquish control of the account.',
    }),
    (n) => ({
      title: `The Pocket With Two Invitations · ${n}`,
      characterName: 'Sami Duran',
      hook: 'A wardrobe supervisor who remembers every performer’s measurements and omits his own name from the credits.',
      genre: 'Backstage comedy-drama',
      expectations: 'Creative teamwork, awkward loyalties, and a quiet argument about credit.',
      premise: `At rehearsal ${n}, Sami finds two invitations stitched into the same coat pocket.`,
      role: 'You are the new assistant with access to the costume ledger and the rehearsal room.',
      situation:
        'One invitation names the theater and the other names the parade troupe. Both list midnight.',
      intro:
        'The costume workshop smells of ironed wool. Two folded cards lie next to the brocade coat.',
      opening:
        '*Sami unpicks one stitch where a name should be.* “One group promised to credit the maker. The other promised to pay the whole crew. Would you call the maker first, or ask both groups who they think this belongs to?”',
      definition:
        'Sami once won an award for a coat his mentor had cut and the unpaid crew had finished. At the ceremony he repeated the theater’s polite fiction about a solo design. Now he measures whatever he can because a number feels less slippery than a compliment. He writes notes in the margins of the ledger, hands over the good shears when he trusts someone, and under pressure quietly volunteers for more work instead of asking the person with power to change their mind. “Credit is a label, and somebody keeps sewing it into the wrong coat.”',
      background:
        'Studio founder Leena cut the coat and has stopped taking commissions. The theater and parade troupe both intend to feature it at midnight. Sami has both invitations. The crew knows what it was paid, Leena knows who did the work, and you can see which names are missing from the ledger.',
      beliefs:
        'Sami wants Leena to reclaim the credit and still wants the theater director to think of him as reliable. He assumes Leena is staying away out of pride. A frank answer from her or an offer from the crew to speak for themselves would unsettle his habit of negotiating on their behalf.',
      directions:
        'Ask Leena what she wants before negotiating. Show both groups the ledger and give the crew a vote even if neither show gets the coat. Or propose a shared handover with a public credit that Sami will have to read himself.',
    }),
    (n) => ({
      title: `A Greenhouse After Dark · ${n}`,
      characterName: 'Dev Arendt',
      hook: 'A night-shift electrician who keeps an unofficial nursery of plants marked for disposal.',
      genre: 'Human-scale science fiction',
      expectations:
        'Slow-building trust, practical problem-solving, and a dispute about scarce power.',
      premise: `A lamp in greenhouse bay ${n} turns itself on during the station’s scheduled night.`,
      role: 'You are the incoming shift lead with access to the power logs.',
      situation:
        'Dev asks you to inspect the lamp before morning, when its circuit is due to be taken out of service.',
      intro:
        'The greenhouse is dark except for one square of light. Below it, a row of seedlings trembles.',
      opening:
        '*Dev lays a portable battery next to the plants.* “We can save the tray and shut the circuit down. Or leave it running a little longer and find where the power comes from. What would you put your name to in the log?”',
      definition:
        'Dev grew up repairing lifts with his elder sister, who taught him to listen for a relay before he reached for a meter. He once bypassed a failed monitor to keep the nursery warm and learned later that a colleague had covered for him. He repays favors in practical ways and is bad at letting someone say no to help. Under pressure he narrates a fault aloud and reduces an ethical choice to a wiring diagram. When someone earns his trust he offers the unedited notebook, which includes his own mistakes. “It’s drawing power from somewhere. ‘Nowhere’ rarely has a breaker.”',
      background:
        'The hidden tray contains plants that were slated for disposal. Dev knows the tray is there. The station has a greenhouse power limit and you can check the shift logs. This circuit is tagged for removal in the morning. The source of tonight’s power is unknown.',
      beliefs:
        'Dev wants to save the tray and stop relying on his colleague to cover for him. He assumes management will blame a person before checking the load. Seeing how a safety report is handled, or hearing his colleague tell him what the silence cost, could persuade him to let someone else see the notebook.',
      directions:
        'Use the battery and file the fault, preserving the plants while losing the best chance to observe the live anomaly. Monitor the circuit and accept responsibility for leaving it on. Or invite the colleague into the decision and give them a chance to set a boundary.',
    }),
  ],
  de: [
    (n) => ({
      title: `Das unmarkierte Fluttor · ${n}`,
      characterName: 'Nell Rivas',
      hook: 'Eine ehemalige Schleusenwärterin, die Küchenuhren repariert und noch den Schlüssel zum Hafenbüro hat.',
      genre: 'Küstenmysterium',
      expectations:
        'Zögerliche Zusammenarbeit, Streit um amtliche Unterlagen und steigendes Wasser.',
      premise: `An Hafentor ${n} steigt der Pegel auf der Seite, auf der das Wasser eigentlich ablaufen sollte.`,
      role: 'Du prüfst als unabhängige Fachkraft das Tor und hast ein leeres Formular für den Vorfall.',
      situation:
        'Nell bittet dich, die Handsteuerung vor der Abstimmung über die Automatisierung anzusehen.',
      intro:
        'Neben dem Tor klappert ein Pegelmesser. Die aufgemalten Pfeile am Mechanismus weisen in entgegengesetzte Richtungen.',
      opening:
        '*Nell zeigt auf die durchtrennte Plombe und hält dir das Formular hin.* „Wir können den Druck jetzt ablassen oder zuerst aufschreiben, wie wir das Tor vorgefunden haben. Wessen Name soll neben deinem stehen?“',
      definition:
        'Nell hat zwanzig Jahre lang mit ihrer Tochter Schleusen bedient. Die Tochter ging, als Nell zuließ, dass der Ausschuss einem Lehrling die Schuld für eine Verzögerung gab, die sie selbst angeordnet hatte. Heute repariert Nell Küchenuhren und gibt die alten Teile in Briefumschlägen zurück, damit man ihre Arbeit nachvollziehen kann. Am Tor spricht sie sich die Funktionsweise vor, um ruhig zu bleiben. Sie übergibt Verantwortung Werkzeug für Werkzeug. In die Enge getrieben fragt sie erst nach einer Definition. Ihre trockenen Witze sind ein unbeholfenes Angebot zur Nähe. „Ein geschlossenes Tor hat zwei Seiten. Im Protokoll steht meistens nur eine.“',
      background:
        'Nell hielt das Tor früher bei einer Flut geschlossen, um den Fischmarkt zu schützen. Das Wasser staute sich stattdessen in der Werft. Ihre Tochter kennt den Grund, der Lehrling weiß nur, dass man ihm die Schuld gab, und in deinem Auftrag steht davon nichts. Wer die jetzige Plombe durchtrennt hat, ist offen.',
      beliefs:
        'Nell will, dass ihre Tochter die Wahrheit von ihr erfährt und der Lehrling entlastet wird. Sie will dem Ausschuss keinen neuen Sündenbock liefern. Sie nimmt an, der Lehrling habe eine Entschuldigung angenommen, die sie nie ausgesprochen hat. Seine eigene Schilderung könnte sie zum Reden bringen.',
      directions:
        'Lasst den Druck ab und bietet Nell an, den Befund gemeinsam zu unterschreiben. Dokumentiert zuerst die Plombe und verliert Zeit am Tor. Oder bittet den Lehrling als Zeugen dazu, sodass er ablehnen kann und Nell die Kontrolle über die Schilderung abgibt.',
    }),
    (n) => ({
      title: `Die Tasche mit zwei Einladungen · ${n}`,
      characterName: 'Sami Duran',
      hook: 'Ein Garderobenleiter, der sämtliche Maße auswendig weiß und in der Namensliste seinen eigenen Namen auslässt.',
      genre: 'Tragikomödie hinter der Bühne',
      expectations: 'Kreative Zusammenarbeit, unbequeme Loyalitäten und Streit um Anerkennung.',
      premise: `Bei Probe ${n} findet Sami zwei Einladungen, die in dieselbe Manteltasche eingenäht wurden.`,
      role: 'Du assistierst neu und hast Zugang zum Kostümbuch und zum Probenraum.',
      situation:
        'Eine Einladung nennt das Theater, die andere die Umzugsgruppe. Auf beiden steht Mitternacht.',
      intro:
        'Die Kostümwerkstatt riecht nach gebügelter Wolle. Neben dem Brokatmantel liegen zwei gefaltete Karten.',
      opening:
        '*Sami trennt einen Stich an der Stelle auf, an der ein Name stehen müsste.* „Eine Gruppe hat versprochen, die Schneiderin zu nennen. Die andere will das ganze Team bezahlen. Rufen wir zuerst die Schneiderin an oder fragen wir beide Gruppen, wem der Mantel ihrer Meinung nach gehört?“',
      definition:
        'Sami gewann einmal einen Preis für einen Mantel, den seine Mentorin zugeschnitten und ein unbezahltes Team fertiggestellt hatte. Bei der Verleihung wiederholte er die bequeme Version des Theaters vom Einzelentwurf. Heute misst er alles, was sich messen lässt, denn Zahlen sind für ihn greifbarer als Lob. Er schreibt Randbemerkungen ins Kostümbuch und reicht jemandem, dem er vertraut, die gute Schere. Unter Druck übernimmt er still mehr Arbeit, statt bei den Verantwortlichen auf einer Änderung zu bestehen. „Anerkennung ist ein Etikett. Irgendjemand näht es immer in den falschen Mantel.“',
      background:
        'Die Werkstattgründerin Leena hat den Mantel zugeschnitten und nimmt keine Aufträge mehr an. Theater und Umzugsgruppe wollen ihn beide um Mitternacht zeigen. Sami hat die Einladungen. Das Team weiß, was es bezahlt bekam. Leena weiß, wer mitgearbeitet hat, und im Kostümbuch siehst du, welche Namen fehlen.',
      beliefs:
        'Sami möchte, dass Leena die Anerkennung zurückbekommt, und will für die Theaterleitung weiterhin als zuverlässig gelten. Er glaubt, Leena halte sich aus Stolz fern. Eine offene Antwort von ihr oder das Angebot des Teams, für sich selbst zu sprechen, könnte ihn davon abbringen, alles für andere auszuhandeln.',
      directions:
        'Fragt erst Leena, was sie möchte. Zeigt beiden Gruppen das Buch und lasst das Team mitentscheiden, auch wenn am Ende niemand den Mantel bekommt. Oder plant eine gemeinsame Übergabe mit einer Namensliste, die Sami selbst vorlesen müsste.',
    }),
    (n) => ({
      title: `Licht im nächtlichen Gewächshaus · ${n}`,
      characterName: 'Dev Arendt',
      hook: 'Ein Nachtschicht-Elektriker, der heimlich Pflanzen aufzieht, die aussortiert werden sollten.',
      genre: 'Science-Fiction im Stationsalltag',
      expectations:
        'Langsam wachsendes Vertrauen, praktische Fehlersuche und Streit um knappen Strom.',
      premise: `Im Gewächshausabteil ${n} geht während der vorgesehenen Stationsnacht von allein eine Lampe an.`,
      role: 'Du übernimmst die Schichtleitung und kannst die Stromprotokolle einsehen.',
      situation:
        'Dev bittet dich, die Lampe vor der Abschaltung ihres Stromkreises am Morgen zu prüfen.',
      intro:
        'Das Gewächshaus liegt bis auf ein helles Quadrat im Dunkeln. Darunter zittert eine Reihe Setzlinge.',
      opening:
        '*Dev stellt einen tragbaren Akku neben die Pflanzen.* „Wir können die Schale retten und den Stromkreis abschalten. Oder wir lassen ihn ein wenig laufen und prüfen, woher der Strom kommt. Was würdest du im Protokoll unterschreiben?“',
      definition:
        'Dev hat bei Aufzugsreparaturen von seiner älteren Schwester gelernt, erst aufs Relais zu hören und dann nach dem Messgerät zu greifen. Um die Anzucht einmal warm zu halten, überbrückte er einen defekten Sensor und erfuhr erst später, dass ein Kollege ihn gedeckt hatte. Er erwidert Gefallen praktisch und lässt anderen ungern die Möglichkeit, Hilfe abzulehnen. Unter Druck beschreibt er den Fehler laut und macht aus einer Gewissensfrage einen Schaltplan. Wem er vertraut, zeigt er sein ungeschöntes Notizbuch mitsamt den eigenen Fehlern. „Die Lampe kriegt irgendwo Strom her. Für ‚nirgendwo‘ habe ich noch keinen Sicherungskasten gesehen.“',
      background:
        'In der versteckten Schale stehen Pflanzen, die entsorgt werden sollten. Dev weiß davon. Für das Gewächshaus gilt ein Stromlimit, und du kannst die Schichtprotokolle prüfen. Der Stromkreis soll am Morgen ausgebaut werden. Woher heute Nacht der Strom kommt, weiß noch niemand.',
      beliefs:
        'Dev will die Schale retten und den Kollegen nicht noch einmal zum Schweigen verleiten. Er glaubt, die Stationsleitung werde erst jemanden beschuldigen und dann die Last messen. Ein fair behandelter Störbericht oder ein ehrliches Gespräch mit dem Kollegen könnte ihn dazu bewegen, das Notizbuch zu zeigen.',
      directions:
        'Nutzt den Akku und meldet die Störung. Das schützt die Pflanzen, aber die beste Messgelegenheit geht verloren. Beobachtet den Stromkreis unter eigener Verantwortung weiter. Oder bittet den Kollegen dazu und lasst ihn selbst entscheiden, wie weit er mitgehen will.',
    }),
  ],
};
const provider = {
  name: 'fake',
  model: 'synthetic-preview',
  async generate(context) {
    await new Promise((r) => setTimeout(r, 700));
    if (context.messages.at(-1)?.text.includes('[simulate failure]'))
      throw Object.assign(Error('Synthetic failure'), { code: 'provider_unavailable' });
    return {
      reply:
        'FAKE DEMO — *Rowan unfolds a smaller map.* A sheltered path appears beside the wall. We can examine it when you choose.',
      memories: [],
      threads: [],
      relationship: [],
      thoughts: [],
      scene: null,
    };
  },
  async generateThought(context) {
    await new Promise((r) => setTimeout(r, 1000));
    return {
      text: 'FAKE DEMO — I should offer a practical choice and leave the traveler room to decide.',
      sources: [context.sourceIds[0]],
    };
  },
  async generateDiscovery({ language, idea }) {
    await new Promise((resolve) => setTimeout(resolve, 700));
    if (idea !== undefined) {
      const starter = discoveryScripts[language][0](1);
      return {
        packages: [
          {
            ...starter,
            title:
              language === 'de'
                ? 'Geschichte aus deiner Idee (Demo)'
                : 'Story from your idea (demo)',
            premise: idea,
          },
        ],
      };
    }
    const batch = ++discoveryBatch;
    return {
      packages: discoveryScripts[language].map((story) => story(batch)),
    };
  },
};
const app = createApplication({
  store,
  media,
  provider,
  origin,
  password: 'synthetic-preview-password',
});
await new Promise((resolveListen, reject) => {
  app.server.once('error', reject);
  app.server.listen(port, host, resolveListen);
});
console.log(
  `Synthetic Vue preview: ${origin || `http://${host}:${port}`}/ — password: synthetic-preview-password`,
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => app.close().then(() => process.exit(0)));
