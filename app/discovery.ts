import { discoveryFields } from '../shared/discovery.ts';
import type {
  DiscoveryFields,
  DiscoveryPackage,
  DiscoveryRequest,
  DiscoverySummary,
} from '../shared/discovery.ts';

export const MAX_KEPT_PACKAGES = 12;
export const MAX_DISCOVERY_REQUESTS = 1000;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export const discoveryRequestId = /^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/;
export interface DiscoveryActivity {
  active: string[];
  ideaId?: string;
  kept: string[];
  dismissed: string[];
  recentPremises: string[];
  requests: DiscoveryRequest[];
}
export interface DiscoveryBackup {
  version: 1;
  packages: DiscoveryPackage[];
  activity: DiscoveryActivity;
}

export function readDiscoveryBackup(candidate: unknown): DiscoveryBackup {
  const value = candidate as DiscoveryBackup;
  const matches = (object: unknown, keys: string[]) =>
    !!object &&
    typeof object === 'object' &&
    !Array.isArray(object) &&
    Object.keys(object).length === keys.length &&
    keys.every((key) => Object.hasOwn(object, key));
  if (!matches(value, ['version', 'packages', 'activity']) || value.version !== 1)
    throw invalidPackage();
  const { packages, activity } = value;
  const starterIds = new Set(starters.map((item) => item.id));
  const isId = (id: unknown): id is string =>
    typeof id === 'string' && (starterIds.has(id) || uuid.test(id));
  const ids = (list: unknown, limit: number): list is string[] =>
    Array.isArray(list) &&
    list.length <= limit &&
    list.every(isId) &&
    new Set(list).size === list.length;
  if (
    !matches(activity, [
      'active',
      'kept',
      'dismissed',
      'recentPremises',
      'requests',
      ...(activity?.ideaId === undefined ? [] : ['ideaId']),
    ]) ||
    !ids(activity.active, 3) ||
    activity.active.some((id) => starterIds.has(id)) ||
    (activity.ideaId !== undefined &&
      (typeof activity.ideaId !== 'string' ||
        !uuid.test(activity.ideaId) ||
        activity.active.includes(activity.ideaId))) ||
    !ids(activity.kept, MAX_KEPT_PACKAGES) ||
    !ids(activity.dismissed, 27) ||
    !Array.isArray(activity.recentPremises) ||
    activity.recentPremises.length > 12 ||
    !activity.recentPremises.every(
      (item) => typeof item === 'string' && item.length <= discoveryFields.premise,
    ) ||
    !Array.isArray(activity.requests) ||
    activity.requests.length > MAX_DISCOVERY_REQUESTS ||
    !activity.requests.every(
      (r) =>
        matches(r, r?.error === undefined ? ['id', 'status'] : ['id', 'status', 'error']) &&
        typeof r.id === 'string' &&
        discoveryRequestId.test(r.id) &&
        ['complete', 'failed', 'interrupted'].includes(r.status) &&
        (r.error === undefined || (typeof r.error === 'string' && /^[a-z_]{1,60}$/.test(r.error))),
    ) ||
    new Set(activity.requests.map((request) => request.id)).size !== activity.requests.length ||
    !Array.isArray(packages) ||
    packages.length >
      3 +
        Number(activity.ideaId !== undefined) +
        MAX_KEPT_PACKAGES +
        starters.length +
        germanStarters.length
  )
    throw invalidPackage();
  const visible = new Set([...activity.active, ...activity.kept]);
  if (activity.ideaId) visible.add(activity.ideaId);
  const packageIds = new Set<string>();
  for (const item of packages) {
    if (!item || typeof item !== 'object') throw invalidPackage();
    const { id, version, ...fields } = item;
    if (
      (!isId(id) && !germanStarters.some((item) => item.id === id)) ||
      version !== 1 ||
      packageIds.has(id) ||
      (!visible.has(id) && !starterIds.has(canonicalStarterId(id)))
    )
      throw invalidPackage();
    readDiscoveryFields(fields);
    packageIds.add(id);
  }
  for (const id of visible)
    if ((!starterIds.has(id) && !packageIds.has(id)) || activity.dismissed.includes(id))
      throw invalidPackage();
  return value;
}
const packageSchema = {
  type: 'object',
  properties: Object.fromEntries(
    Object.keys(discoveryFields).map((key) => [key, { type: 'string' }]),
  ),
  required: Object.keys(discoveryFields),
  additionalProperties: false,
};
export const discoverySchema = {
  type: 'object',
  properties: { packages: { type: 'array', items: packageSchema } },
  required: ['packages'],
  additionalProperties: false,
};
export const distinctText = (value: string) =>
  value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export function readDiscoveryBatch(candidate: unknown, count: 1 | 3 = 3): DiscoveryFields[] {
  try {
    const packages = (candidate as { packages: unknown[] }).packages;
    if (
      Object.keys(candidate as object).length !== 1 ||
      !Array.isArray(packages) ||
      packages.length !== count
    )
      throw invalidPackage();
    const items = packages.map(readDiscoveryFields);
    for (const key of ['title', 'premise', 'characterName'] as const) {
      const values = items.map((item) => distinctText(item[key]));
      if (values.some((value) => !value) || new Set(values).size !== items.length)
        throw invalidPackage();
    }
    return items;
  } catch {
    throw Object.assign(Error('The discovery batch failed validation.'), {
      code: 'invalid_output',
    });
  }
}

export const starters: readonly DiscoveryPackage[] = [
  {
    id: 'bell-at-low-water',
    version: 1,
    title: 'The Bell at Low Water',
    characterName: 'Mara Venn',
    hook: 'A meticulous tidekeeper whose predictions have earned enemies.',
    genre: 'Coastal mystery',
    expectations: 'Uneasy teamwork, folklore, and peril at sea.',
    premise: 'A warning bell rings beneath the harbor during the lowest tide in years.',
    role: 'You are a visiting repairer commissioned to inspect the harbor bell.',
    situation: 'Mara offers access to the sealed tide stairs before the water rises.',
    definition:
      'Mara learned the harbor by holding the lead line for her mother, who always took a second reading when the first one was convenient. Years later, Mara signed a reassuring tide table after taking only one reading. The surge ruined her brother’s boat. Her brother still has supper with her on Thursdays, but he won’t ask for her forecast.\n\nShe is precise about distances and evasive about feelings. She lays tools out in the order she’ll need them, gives a competent stranger the better lantern, and shows warmth by asking their opinion before offering hers. When challenged in public she becomes formal and can mistake a request for reassurance for a demand to conceal bad news. When trust develops she admits what she measured and what she guessed. “That is what the chart says. The water has declined to sign it.”',
    intro:
      'The ebb exposes green steps beneath the quay. Nobody on the harbor wall acknowledges the bell.',
    opening:
      '*Mara holds her lantern over the first step. Her signature sits at the bottom of the newer map.* “We can go down now, or ask the fishing families to witness the reading. If we wait, the lower stairs may go under. What would you do with the time we have?”',
    background:
      'A second bell hangs in a bypass chamber built to divert surges away from the lower quay. Mara knows the chamber exists and has a survey that leaves the fishing stairs out. The fishing families know the stairs flood but were never shown the survey. The visiting repairer knows the public commission and can ask to see the records. The cause of today’s ringing is open.',
    beliefs:
      'Mara wants to publish a tide table her brother would trust. She suspects her predecessor falsified the soundings to protect the harbor families, and assumes they would rather keep the discrepancy quiet. Her brother’s account of the last flood or a fisher asking to see the raw measurements could challenge both assumptions.',
    directions:
      'Sound the bypass now while access is still possible, with the risk that knowledge stays in two pairs of hands. Ask the fishing families to witness the survey, giving them a say and using up part of the tide window. Challenge the official record first, putting Mara’s own earlier signature in view and giving her a chance to take responsibility.',
  },
  {
    id: 'midnight-mending',
    version: 1,
    title: 'Midnight Mending',
    characterName: 'Ivo Sen',
    hook: 'An exuberant tailor with a generous streak and an inconvenient grudge.',
    genre: 'Neighborhood comedy',
    expectations: 'Creative collaboration, mild rivalry, and comic mishaps.',
    premise:
      'One community theater and one parade troupe have booked the same absurdly ornate jacket.',
    role: 'You are a new volunteer at the neighborhood costume workshop.',
    situation: 'Ivo has discovered the double booking just before a late-night fitting.',
    definition:
      'Ivo learned pattern cutting from his aunt, who kept the workshop open by swapping repairs for food when the neighborhood fell on hard times. When the theater offered him his first paid credit, he accepted it without asking whose hours would be cut. He still carries his aunt’s bent thimble, and he puts his apprentices’ names on work before his own.\n\nIvo is extravagant in public and painstaking in private. He calls a problem a fitting, offers scraps so people can try an idea without risking the good cloth, and jokes when he senses an argument. Under pressure he promises two people incompatible things and tries to sew his way out of it. With someone he trusts, he can put down the needle and ask for help. “We can fix the sleeve. The booking slips are a less cooperative fabric.”',
    intro:
      'Lamplight spills from the costume workshop. In the front window, a brocade jacket seems to have acquired too many pockets.',
    opening:
      '*Ivo sets two booking slips beside the jacket. He has initialed both.* “I can cut it into two pieces, but there’s only one gold panel. We could call them before I touch it. Would you tell them I made the mistake, or hear what each of them needs first?”',
    background:
      'The jacket separates into two garments, but both groups paid for the dramatic gold back panel. Ivo knows how it comes apart. The volunteer has seen the finished jacket and can read both booking slips. The theater director helped pay the workshop’s rent last winter. The parade organizer supplies the volunteers who keep it open on Saturdays.',
    beliefs:
      'Ivo wants to thank both groups without letting either claim the workshop. He assumes the theater director sees a compromise as an admission that he is still an amateur. The director asking how the work should be credited, or the parade organizer admitting they can use a simpler outfit, could make a direct conversation feel possible.',
    directions:
      'Split the jacket and let the two groups negotiate who gets the panel. Offer to lend the jacket intact at separate times, taking a risk on transport. Make the double booking public and invite a shared entrance, giving both groups a chance to decline and leaving Ivo to explain his mistake.',
  },
  {
    id: 'quiet-orbit',
    version: 1,
    title: 'A Quiet Orbit',
    characterName: 'Tess Okafor',
    hook: 'A reserved station gardener with a dry wit and a talent for asking difficult favors.',
    genre: 'Low-stakes science fiction',
    expectations: 'Slow-building trust and a puzzle involving plants.',
    premise: 'Seedlings in a tiny orbital greenhouse have started leaning toward an unlit wall.',
    role: 'You are the incoming relief worker in the greenhouse.',
    situation: 'At handover, Tess offers to show you what the logs have missed.',
    definition:
      'Tess kept a tray of seedlings alive through her first station blackout by sacrificing the light on her own bunk. Her mentor filed it as an equipment fault to protect her from discipline. Tess was grateful until she learned the same report blamed the night electrician. She is now the person who annotates every improvised repair, even the ones nobody asked her to record.\n\nShe listens before speaking, gives small practical gifts, and has a dry sense of humor about station rules. When nervous she leaves three possible explanations on the whiteboard and crosses out the easiest one first. Under pressure she can demand one more measurement after the useful answer is clear. With someone she trusts, she’ll share half-finished work. “If the chicory has filed a maintenance request, nobody copied me.”',
    intro:
      'Beyond the greenhouse windows, sunrise moves along the hull. Inside, a row of seedlings leans into the shade.',
    opening:
      '*Tess slides an empty planting tray onto the bench and turns the logbook toward you.* “We can run a comparison quietly, or sign this together and call maintenance. If we sign it, I want your name on what you see. How would you start?”',
    background:
      'A decommissioned service channel runs behind the wall. Tess has an original diagram marked by the mentor who designed the greenhouse. The relief worker knows the room layout and can access the ordinary logs. The current maintenance plan lists the channel as closed, and the cause of the seedlings’ movement is open.',
    beliefs:
      'Tess suspects vibration and fears her mentor will quietly fix the problem and file an easier explanation. She wants credit for the relief worker’s observations and dreads naming the mentor in a report that could affect their standing. An independently logged anomaly or a candid conversation with the mentor could change which risk she is willing to take.',
    directions:
      'Run a comparison overnight, keeping the inquiry quiet and risking another shift of delay. Log the anomaly openly, which protects the evidence and may bring in oversight. Invite the mentor to inspect the diagram together, leaving room for honest cooperation and for Tess to name what happened to the electrician.',
  },
];

export const germanStarters: readonly DiscoveryPackage[] = [
  {
    id: 'bell-at-low-water-de',
    version: 1,
    title: 'Die Glocke bei Ebbe',
    characterName: 'Mara Venn',
    hook: 'Eine akribische Gezeitenwächterin, die sich mit ihren Vorhersagen Feinde gemacht hat.',
    genre: 'Küstenmysterium',
    expectations: 'Zögerliche Zusammenarbeit, alte Sagen und Gefahren auf See.',
    premise: 'Beim niedrigsten Wasserstand seit Jahren läutet eine Warnglocke unter dem Hafen.',
    role: 'Du bist zur Reparatur angereist und hast den Auftrag, die Hafenglocke zu untersuchen.',
    situation:
      'Mara bietet dir Zugang zur versiegelten Gezeitentreppe an, bevor das Wasser steigt.',
    definition:
      'Mara hat den Hafen am Senkblei ihrer Mutter kennengelernt. Die nahm immer eine zweite Messung vor, wenn ihr die erste zu gut passte. Jahre später unterschrieb Mara nach nur einer Messung eine beruhigende Gezeitentabelle. Die Flut zerstörte das Boot ihres Bruders. Er isst noch jeden Donnerstag mit ihr zu Abend, fragt sie aber nicht mehr nach dem Wasserstand.\n\nBei Entfernungen ist Mara genau, bei Gefühlen ausweichend. Sie legt Werkzeug in Arbeitsreihenfolge aus und überlässt einer fähigen Person die bessere Laterne. Wer ihr vertraut, darf zuerst sagen, was ihm aufgefallen ist. Vor Publikum wird Mara förmlich und hält die Bitte um Beruhigung schnell für eine Aufforderung zum Verschweigen. Unter vier Augen gibt sie zu, was sie nur geschätzt hat. „So steht es in der Karte. Das Wasser hat die Unterschrift verweigert.“',
    intro:
      'Die Ebbe legt grüne Stufen unter der Kaimauer frei. Oben auf der Hafenmauer reagiert niemand auf die Glocke.',
    opening:
      '*Mara hält ihre Laterne über die erste Stufe. Unten auf der neueren Karte steht ihre Unterschrift.* „Wir können jetzt hinunter oder die Fischerfamilien bitten, bei der Messung dabei zu sein. Wenn wir warten, stehen die unteren Stufen vielleicht unter Wasser. Was würdest du mit der Zeit anfangen, die uns bleibt?“',
    background:
      'In einer alten Umgehungskammer hängt eine zweite Glocke. Der Nebenkanal sollte Hochwasser vom unteren Kai ableiten. Mara kennt die Kammer und besitzt eine Vermessung, in der die Fischertreppe fehlt. Die Familien wissen, dass die Treppe überflutet wird, haben die Karte aber nie gesehen. Du kennst den öffentlichen Auftrag und kannst Einsicht verlangen. Die Ursache des Läutens ist offen.',
    beliefs:
      'Mara will eine Gezeitentabelle veröffentlichen, der ihr Bruder trauen würde. Sie vermutet, dass ihr Vorgänger die Tiefenmessungen zum Schutz der Hafenfamilien gefälscht hat und dass ihnen Schweigen lieber wäre. Der Bericht ihres Bruders über die letzte Flut oder die Bitte einer Fischerin um die Rohdaten könnten ihre Annahmen erschüttern.',
    directions:
      'Ihr könnt den Nebenkanal ausloten, solange er zugänglich ist. Dann wissen zunächst nur zwei Personen davon. Ihr könnt die Fischerfamilien einladen, damit sie mitreden, und dafür Zeit im knappen Gezeitenfenster opfern. Oder ihr fechtet zuerst die amtliche Karte an. Dann kommt auch Maras alte Unterschrift zur Sprache, und sie kann Verantwortung übernehmen.',
  },
  {
    id: 'midnight-mending-de',
    version: 1,
    title: 'Mitternacht an der Nähmaschine',
    characterName: 'Ivo Sen',
    hook: 'Ein überschwänglicher Schneider mit einem großzügigen Herzen und einer ungelegenen Fehde.',
    genre: 'Nachbarschaftskomödie',
    expectations: 'Kreative Zusammenarbeit, ein bisschen Rivalität und komische Missgeschicke.',
    premise: 'Das Laientheater und die Umzugsgruppe haben dieselbe absurd verzierte Jacke gebucht.',
    role: 'Du hilfst zum ersten Mal ehrenamtlich in der Kostümwerkstatt des Viertels aus.',
    situation: 'Ivo entdeckt die Doppelbuchung kurz vor einer späten Anprobe.',
    definition:
      'Ivo lernte den Zuschnitt bei seiner Tante. Als das Geld im Viertel knapp war, tauschte sie Reparaturen gegen Lebensmittel und hielt so die Werkstatt offen. Als das Theater Ivo seinen ersten bezahlten Auftrag anbot, sagte er zu, ohne zu fragen, wessen Arbeitszeit dafür gekürzt würde. Er trägt noch den verbogenen Fingerhut seiner Tante und schreibt die Namen seiner Lehrlinge vor seinen eigenen.\n\nVor Publikum ist Ivo überschwänglich, allein arbeitet er penibel. Er nennt ein Problem eine Anprobe, reicht Stoffreste zum Ausprobieren und macht Witze, sobald sich Streit ankündigt. Unter Druck macht er zwei Menschen unvereinbare Versprechen und versucht, sich mit der Nähmaschine herauszuarbeiten. Bei jemandem, dem er vertraut, legt er die Nadel hin und bittet um Hilfe. „Den Ärmel kriegen wir hin. Die Buchungszettel sind aus störrischerem Stoff.“',
    intro:
      'Lampenlicht fällt aus der Kostümwerkstatt. Im Schaufenster scheint eine Brokatjacke über Nacht zu viele Taschen bekommen zu haben.',
    opening:
      '*Ivo legt zwei Buchungszettel neben die Jacke. Auf beiden stehen seine Initialen.* „Ich kann sie teilen, aber das goldene Rückenteil gibt es nur einmal. Wir könnten anrufen, bevor ich schneide. Würdest du ihnen gleich von meinem Fehler erzählen oder zuerst hören, was sie brauchen?“',
    background:
      'Die Jacke lässt sich teilen, doch beide Gruppen haben für das auffällige goldene Rückenteil bezahlt. Ivo kennt den Schnitt. Du hast die fertige Jacke gesehen und kannst beide Buchungszettel lesen. Die Theaterleitung half im letzten Winter bei der Werkstattmiete. Die Umzugsgruppe stellt das Team, das samstags die Werkstatt offen hält.',
    beliefs:
      'Ivo will sich bei beiden Gruppen bedanken, ohne einer die Werkstatt zu überlassen. Er glaubt, die Theaterleitung werde jeden Kompromiss als Beweis sehen, dass er noch ein Anfänger ist. Wenn sie nach der richtigen Namensnennung fragt oder die Umzugsgruppe mit einem schlichteren Kostüm zufrieden wäre, könnte er sich an ein offenes Gespräch wagen.',
    directions:
      'Teilt die Jacke und lasst beide Gruppen über das Rückenteil verhandeln. Leiht sie am Stück zu verschiedenen Zeiten aus und wagt den knappen Transport. Oder legt die Doppelbuchung offen und schlagt einen gemeinsamen Auftritt vor. Beide Gruppen dürfen ablehnen, und Ivo muss erklären, wie es dazu kam.',
  },
  {
    id: 'quiet-orbit-de',
    version: 1,
    title: 'Ein stiller Orbit',
    characterName: 'Tess Okafor',
    hook: 'Eine zurückhaltende Stationsgärtnerin mit trockenem Humor, die auch um unbequeme Gefallen bittet.',
    genre: 'Ruhige Science-Fiction',
    expectations: 'Langsam wachsendes Vertrauen und ein Rätsel rund um Pflanzen.',
    premise:
      'In einem kleinen Gewächshaus im Orbit neigen sich die Setzlinge zu einer unbeleuchteten Wand.',
    role: 'Du übernimmst die nächste Schicht im Gewächshaus.',
    situation: 'Bei der Übergabe bietet Tess an, dir zu zeigen, was in den Protokollen fehlt.',
    definition:
      'Bei ihrem ersten Stromausfall auf der Station rettete Tess eine Pflanzschale auf Kosten der Lampe an ihrer Koje. Ihre Mentorin meldete einen Gerätefehler, um Tess vor einer Strafe zu schützen. Tess war dankbar, bis sie erfuhr, dass der Bericht dem Nachtschicht-Elektriker die Schuld gab. Seitdem schreibt sie jede improvisierte Reparatur auf, auch die, nach der niemand gefragt hat.\n\nTess hört erst zu, macht kleine praktische Geschenke und kommentiert Stationsregeln mit trockenem Humor. Wenn sie nervös ist, schreibt sie drei Erklärungen an die Tafel und streicht die bequemste zuerst. Unter Druck verlangt sie gern noch eine Messung, obwohl die Antwort schon brauchbar wäre. Bei jemandem, dem sie vertraut, zeigt sie auch halbfertige Arbeit. „Wenn der Chicorée einen Wartungsantrag gestellt hat, hat mich niemand in Kopie gesetzt.“',
    intro:
      'Vor den Gewächshausfenstern wandert die aufgehende Sonne über die Außenhülle. Drinnen neigt sich eine Reihe Setzlinge in den Schatten.',
    opening:
      '*Tess schiebt eine leere Pflanzschale auf die Werkbank und dreht das Protokollbuch zu dir.* „Wir können im Stillen einen Vergleich machen oder hier zu zweit unterschreiben und die Wartung rufen. Wenn wir unterschreiben, soll dein Name bei dem stehen, was du beobachtest. Wie würdest du anfangen?“',
    background:
      'Hinter der Wand verläuft ein stillgelegter Wartungsschacht. Tess besitzt einen Originalplan mit Anmerkungen ihrer Mentorin, die das Gewächshaus entworfen hat. Du kennst den Raum und hast Zugriff auf die gewöhnlichen Protokolle. Der aktuelle Wartungsplan führt den Schacht als geschlossen. Warum sich die Setzlinge bewegen, ist offen.',
    beliefs:
      'Tess vermutet Schwingungen und fürchtet, ihre Mentorin könnte den Fehler still beheben und dann eine angenehmere Erklärung melden. Sie will, dass deine Beobachtungen dir zugerechnet werden, scheut aber einen Bericht, der der Mentorin schaden könnte. Eine unabhängig protokollierte Abweichung oder ein offenes Gespräch könnten verändern, welches Risiko sie eingeht.',
    directions:
      'Macht über Nacht einen Vergleich und haltet die Untersuchung leise. Das kostet möglicherweise eine Schicht. Protokolliert die Abweichung offiziell, um die Beobachtung zu sichern und eine Aufsicht einzubeziehen. Oder schaut euch den Plan mit der Mentorin an und gebt Tess die Gelegenheit, über den Elektriker zu sprechen.',
  },
];

export function canonicalStarterId(id: string) {
  return germanStarters.some((item) => item.id === id) ? id.slice(0, -3) : id;
}

export function readDiscoveryFields(candidate: unknown): DiscoveryFields {
  const entries = Object.entries(discoveryFields);
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate))
    throw invalidPackage();
  const value = candidate as Record<string, unknown>;
  if (Object.keys(value).length !== entries.length) throw invalidPackage();
  for (const [key, limit] of entries) {
    const field = value[key];
    if (
      !Object.hasOwn(value, key) ||
      typeof field !== 'string' ||
      !field.trim() ||
      field.length > limit
    )
      throw invalidPackage();
  }
  return value as DiscoveryFields;
}

function invalidPackage() {
  return Object.assign(Error('Invalid story starter.'), { code: 'invalid' });
}

export function summarizePackage(item: DiscoveryPackage): DiscoverySummary {
  const { id, title, characterName, hook, genre, expectations, premise, role, situation } = item;
  return { id, title, characterName, hook, genre, expectations, premise, role, situation };
}
