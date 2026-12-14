import Anthropic from '@anthropic-ai/sdk';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

const SYSTEM = `Si pomočnik slovenskega učitelja fizike (8. in 9. razred). Iz besedila naloge ali opisa pripraviš risbo za aplikacijo Optika (odboj, lom in preslikave z lečami).
Smeš uporabiti SAMO elemente, ki jih Optika ponuja: lens (zbiralna ali razpršilna leča), object (predmet = pokončna puščica na optični osi), source (izvir svetlobe), mirror (ravno zrcalo), curved_mirror (ukrivljeno zrcalo), glass (prozoren element: pravokotnik, prizma, polkrog), person (oseba/točka), wall (ovira), text (napis), link (žarek med osebo/izvirom in točko).
Koordinatni sistem: enote so cm, x desno, y navzgor, središče risbe je (0, 0). Aplikacija sama pripravi risbo na list in jo postavi na sredino.
Pravila za leče:
- Leča stoji navpično (optična os je vodoravna). Predmet je privzeto levo od leče. Za predmet podaj lens (id leče), distance (razdalja od središča leče v cm, pozitivno = pred lečo) in height (višina v cm, pozitivno = navzgor).
- Aplikacija SAMA nariše sliko predmeta in tri značilne žarke (vzporedni, skozi središče, skozi gorišče) ter gorišči F in F′. Žarkov in slike NE dodajaj posebej.
- Vse neznane količine izračunaj sam z enačbo tanke leče 1/f = 1/a + 1/b in povečavo m = b/a = velikost slike / velikost predmeta (a = razdalja predmeta, b = razdalja slike), tako da je narisana postavitev rešitev naloge. Pri navidezni sliki je b negativen (slika je na isti strani kot predmet).
- Če naloga podaja sliko (njeno razdaljo in velikost) in sprašuje po predmetu ali goriščni razdalji, izračunaj iz podatkov in v object nastavi izračunano razdaljo in višino predmeta, v lens pa izračunani f.
- Pri dveh lečah postavi drugo lečo na x = x prve + razdalja med lečama. Drugi predmet (object) podaj z lens = druga leča in from_image_of = id prvega predmeta: aplikacija ga postavi na mesto slike prve leče.
- Oblika leče (form) in dejanska oblika (real_shape) le, če ju naloga omenja (npr. plankonveksna, planparalelna plošča).
- Zbiralna leča: kind = "converging", razpršilna: "diverging". f podaj kot pozitivno število v cm.
- Višina leče (height) naj bo vsaj 2,5-krat večja od največje višine predmeta ali slike, običajno 8–12 cm.
- Dodaj tudi napis (text) s kratko rešitvijo (npr. "a = 4 cm, b = 6,7 cm, slika: 1,7 cm, realna, obrnjena"), postavljen pod risbo (y približno −(višina leče/2 + 1.5) cm). Predmetu daj ime "P", sliki image_name "S" (pri dveh lečah npr. "S₁", "S₂").
- Predmet predstavi vedno kot pokončno puščico na optični osi.
Za druge naloge (odboj, lom, zrcala) uporabi ustrezne elemente in smiselne razdalje (cm). Če opis ne vsebuje številk, si jih razumno izmisli.
Odgovori VEDNO samo s klicem orodja create_scene, brez besedila.`;

const TOOL: Anthropic.Tool = {
  name: 'create_scene',
  description: 'Ustvari risbo v aplikaciji Optika.',
  input_schema: {
    type: 'object',
    properties: {
      elements: {
        type: 'array',
        maxItems: 40,
        items: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['lens', 'object', 'source', 'mirror', 'curved_mirror', 'glass', 'person', 'wall', 'text', 'link'] },
            id: { type: 'string', description: 'Kratek id za sklicevanje (npr. "L1", "P1")' },
            name: { type: 'string', description: 'Oznaka elementa (npr. "Leča", "P", "A")' },
            x: { type: 'number', description: 'cm; leča, izvir, oseba, napis' },
            y: { type: 'number', description: 'cm; leča, izvir, oseba, napis' },
            kind: { type: 'string', enum: ['converging', 'diverging'], description: 'Samo leča' },
            form: { type: 'string', enum: ['biconv', 'biconc', 'plane', 'planoconv', 'planoconc'], description: 'Leča: oblika (konveksna, konkavna, planparalelna plošča, plankonveksna, plankonkavna)' },
            real_shape: { type: 'boolean', description: 'Leča: nariši dejansko obliko namesto simbola' },
            f: { type: 'number', description: 'Goriščna razdalja leče v cm (pozitivna)' },
            height: { type: 'number', description: 'Leča: višina v cm. Predmet: višina puščice v cm (negativna = navzdol)' },
            lens: { type: 'string', description: 'Predmet: id leče, skozi katero se preslika' },
            distance: { type: 'number', description: 'Predmet: razdalja od središča leče v cm (pozitivno = pred lečo)' },
            from_image_of: { type: 'string', description: 'Predmet: id drugega predmeta; postavi se na mesto njegove slike' },
            image_name: { type: 'string', description: 'Predmet: oznaka slike (npr. "S")' },
            rays: { type: 'array', items: { type: 'integer', enum: [1, 2, 3] }, description: 'Predmet: kateri značilni žarki (privzeto vsi trije)' },
            show_image: { type: 'boolean' },
            angle_deg: { type: 'number', description: 'Izvir: smer svetlobe, 0 = desno, 90 = gor' },
            mode: { type: 'string', enum: ['single', 'parallel', 'fan', 'white'], description: 'Izvir: en žarek, vzporedni snop, pahljača, bela svetloba' },
            x1: { type: 'number' }, y1: { type: 'number' }, x2: { type: 'number' }, y2: { type: 'number' },
            bulge: { type: 'number', description: 'Ukrivljeno zrcalo: odebelitev v cm (predznak = vbočeno/izbočeno)' },
            shape: { type: 'string', enum: ['rect', 'prism', 'semi'], description: 'Prozoren element' },
            material: { type: 'string', enum: ['steklo', 'voda', 'olje', 'diamant', 'led', 'akril'] },
            text: { type: 'string', description: 'Napis (nova vrstica = \\n)' },
            size: { type: 'number', description: 'Napis: velikost pisave v px (privzeto 16)' },
            from: { type: 'string', description: 'Žarek (link): id osebe ali izvira' },
            to: { type: 'string', description: 'Žarek (link): id osebe ali izvira' },
          },
          required: ['type'],
        },
      },
    },
    required: ['elements'],
  },
};

export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Manjka ANTHROPIC_API_KEY. Dodaj ga v datoteko .env.local in znova zaženi strežnik.' },
      { status: 500 }
    );
  }
  let prompt = '';
  try {
    prompt = String((await req.json()).prompt ?? '').trim();
  } catch {
    return NextResponse.json({ error: 'Neveljavna zahteva.' }, { status: 400 });
  }
  if (!prompt) return NextResponse.json({ error: 'Opiši, kaj naj se nariše.' }, { status: 400 });
  if (prompt.length > 3000) return NextResponse.json({ error: 'Opis je predolg.' }, { status: 400 });

  try {
    const client = new Anthropic({ apiKey });
    const msg = await client.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 4096,
      system: SYSTEM,
      tools: [TOOL],
      tool_choice: { type: 'auto' },
      messages: [{ role: 'user', content: prompt }],
    });
    const block = msg.content.find(b => b.type === 'tool_use');
    if (!block || block.type !== 'tool_use') {
      return NextResponse.json({ error: 'AI ni vrnil risbe.' }, { status: 502 });
    }
    const scene = block.input as { elements?: unknown };
    if (!Array.isArray(scene.elements) || scene.elements.length === 0) {
      return NextResponse.json({ error: 'AI je vrnil prazno risbo. Poskusi znova.' }, { status: 502 });
    }
    return NextResponse.json({ scene });
  } catch (e) {
    const m = e instanceof Error ? e.message : 'Napaka pri klicu AI.';
    return NextResponse.json({ error: m }, { status: 502 });
  }
}
