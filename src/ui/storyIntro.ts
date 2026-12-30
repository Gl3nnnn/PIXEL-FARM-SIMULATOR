import { el } from './uiKit';
import { mountStoryArt, stopStoryArt } from './storyArt';

type ArtName = 'letter' | 'road' | 'lamp' | 'morning';

interface StoryPage {
  kicker: string;
  title: string;
  paragraphs: string[];
  art: ArtName;
}

export interface StoryIntroOptions {
  onDone: () => void;
}

const PAGES: StoryPage[] = [
  {
    kicker: 'A prologue',
    title: 'The Letter',
    paragraphs: [
      'The letter arrived on the first warm morning of spring, tucked inside a linen envelope sealed with dried clover wax. A heavy brass key slid out onto the table, and after it came a folded deed to a farm on the edge of Valley Town.',
      '"I kept the soil turned as long as I could," the old farmer had written, in ink that still smelled faintly of cedar. "The rest is yours now. Plant early. Mind the frost. And leave a little of the harvest for the birds."',
      'There was no return address, only a crooked, familiar flourish at the bottom of the page. You read the final line twice. By the second time, your boots were already by the door, and the kettle had gone cold behind you.'
    ],
    art: 'letter'
  },
  {
    kicker: 'Chapter I',
    title: 'The Road Back',
    paragraphs: [
      'You remember this valley from one sunlit summer of childhood: clover-deep pastures, a pond crowded with reflections, and a square that hummed late into harvest nights with lanterns and fiddles and the smell of burnt sugar.',
      'The road back is quieter now. Shutters hang askew. The festival stage has weathered to silver-grey, and the old mine sleeps beneath the ridge while empty seed bundles wait in the hall for someone to carry them out.',
      'At the crossroads the painted signpost leans into tall weeds, its letters worn soft by rain, and still it points the same way it always did. Home. It has been waiting a long time for someone to mend it.'
    ],
    art: 'road'
  },
  {
    kicker: 'Chapter II',
    title: 'The Lamp Still Lit',
    paragraphs: [
      'Inside the farmhouse, woodsmoke lingers like a memory that has not quite faded. On the porch a hoe, a dented watering can and a tied pouch of spring seeds sit arranged as if the old farmer had only stepped out for a moment and would be back before dark.',
      'Brambles have claimed half the fence line. The barn door sticks. Something small has made a nest in the eaves and left a scatter of straw on the step. Yet the lantern in the window glows steady and amber, as though it was lit this evening and not a year ago.',
      'Whatever sent him away, he left the light burning for whoever arrived next. Tonight that someone is you.'
    ],
    art: 'lamp'
  },
  {
    kicker: 'Chapter III',
    title: 'The First Morning',
    paragraphs: [
      "This isn't an inheritance. It's a handshake across seasons, offered by an old man to a stranger he trusted with a key.",
      'Wake the soil. Bring warmth back to the village tables. Carry a lantern down to the mine and hear it echo. One furrow at a time, the valley will remember what it was, and then it will grow into something that has never existed before.',
      'Dawn breaks over the ridge. The rooster is already awake, unimpressed. Your first harvest starts now.'
    ],
    art: 'morning'
  }
];

const AUTO_MS = 26000;

export class StoryIntro {
  private root: HTMLElement | null = null;
  private art!: HTMLElement;
  private copy!: HTMLElement;
  private kicker!: HTMLElement;
  private title!: HTMLElement;
  private text!: HTMLElement;
  private dots!: HTMLElement;
  private nextBtn!: HTMLButtonElement;
  private backBtn!: HTMLButtonElement;
  private keyHint!: HTMLElement;
  private autoBtn!: HTMLButtonElement;
  private voiceBtn: HTMLButtonElement | null = null;

  private page = 0;
  private autoTimer: number | undefined;
  private readonly onDone: () => void;
  private keyHandler?: (event: KeyboardEvent) => void;

  constructor(options: StoryIntroOptions) {
    this.onDone = options.onDone;
  }

  mount(): void {
    const root = el('div', 'story-intro');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Prologue: the valley that waited');
    root.innerHTML = `
      <div class="story-scrim" aria-hidden="true"></div>
      <div class="story-card" tabindex="-1">
        <div class="story-frame">
          <div class="story-art"></div>
          <div class="story-copy">
            <div class="story-top">
              <div class="story-overline"><span class="story-overline-line"></span><span>Pixel Farm Simulator</span></div>
              <div class="story-tools">
                <button type="button" class="story-tool story-auto" aria-pressed="false">Auto</button>
                <button type="button" class="story-tool story-voice" aria-pressed="false">Read aloud</button>
                <button type="button" class="story-skip">Skip intro</button>
              </div>
            </div>
            <div class="story-body">
              <div class="story-kicker"></div>
              <h1 class="story-title"></h1>
              <div class="story-text"></div>
            </div>
            <div class="story-footer">
              <div class="story-dots"></div>
              <div class="story-actions">
                <button type="button" class="story-back">Back</button>
                <button type="button" class="story-next">Continue</button>
              </div>
            </div>
            <p class="story-key-hint">Enter to continue</p>
          </div>
        </div>
      </div>`;

    this.root = root;
    this.art = root.querySelector<HTMLElement>('.story-art')!;
    this.copy = root.querySelector<HTMLElement>('.story-copy')!;
    this.kicker = root.querySelector<HTMLElement>('.story-kicker')!;
    this.title = root.querySelector<HTMLElement>('.story-title')!;
    this.text = root.querySelector<HTMLElement>('.story-text')!;
    this.dots = root.querySelector<HTMLElement>('.story-dots')!;
    this.nextBtn = root.querySelector<HTMLButtonElement>('.story-next')!;
    this.backBtn = root.querySelector<HTMLButtonElement>('.story-back')!;
    this.keyHint = root.querySelector<HTMLElement>('.story-key-hint')!;
    this.autoBtn = root.querySelector<HTMLButtonElement>('.story-auto')!;

    root.querySelector<HTMLButtonElement>('.story-skip')!.addEventListener('click', () => this.finish());
    this.nextBtn.addEventListener('click', () => this.next());
    this.backBtn.addEventListener('click', () => this.back());
    this.autoBtn.addEventListener('click', () => this.toggleAuto());

    // Reading the page out loud uses the browser's own speech, so there is no
    // audio to download. Anything without it simply does not offer the button.
    const speech = root.querySelector<HTMLButtonElement>('.story-voice');
    if (speech && 'speechSynthesis' in window) {
      this.voiceBtn = speech;
      speech.addEventListener('click', () => this.toggleVoice());
    } else {
      speech?.remove();
    }

    this.renderPage();
    document.body.appendChild(root);
    this.copy.setAttribute('tabindex', '-1');
    this.copy.focus({ preventScroll: true });
    this.keyHandler = (event: KeyboardEvent) => this.handleKey(event);
    window.addEventListener('keydown', this.keyHandler);
    this.root.querySelector<HTMLElement>('.story-card')?.focus({ preventScroll: true });
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'BUTTON' || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowRight') {
      event.preventDefault();
      this.next();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.back();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.finish();
    }
  }

  private toggleAuto(): void {
    const on = this.autoBtn.getAttribute('aria-pressed') !== 'true';
    this.autoBtn.setAttribute('aria-pressed', String(on));
    this.autoBtn.classList.toggle('is-on', on);
    this.stopAuto();
    if (on) this.startAuto();
  }

  private startAuto(): void {
    this.stopAuto();
    this.autoTimer = window.setInterval(() => this.next(), AUTO_MS);
  }

  private stopAuto(): void {
    if (this.autoTimer !== undefined) {
      window.clearInterval(this.autoTimer);
      this.autoTimer = undefined;
    }
  }

  private toggleVoice(): void {
    if (!this.voiceBtn) return;
    const on = this.voiceBtn.getAttribute('aria-pressed') !== 'true';
    window.speechSynthesis.cancel();
    this.voiceBtn.setAttribute('aria-pressed', String(on));
    this.voiceBtn.classList.toggle('is-on', on);
    if (on) this.speakPage();
  }

  private speakPage(): void {
    if (!this.voiceBtn || this.voiceBtn.getAttribute('aria-pressed') !== 'true') return;
    const page = PAGES[this.page];
    const utterance = new SpeechSynthesisUtterance(`${page.title}. ${page.paragraphs.join(' ')}`);
    utterance.rate = 0.94;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }

  private next(): void {
    if (this.page >= PAGES.length - 1) {
      this.finish();
      return;
    }
    this.page += 1;
    this.renderPage();
  }

  private back(): void {
    if (this.page === 0) return;
    this.page -= 1;
    this.renderPage();
  }

  private renderPage(): void {
    const page = PAGES[this.page];
    this.kicker.textContent = page.kicker;
    this.title.textContent = page.title;

    // The drop cap is its own element rather than a CSS ::first-letter, so the
    // big letter can be nudged into line with the text instead of pushing it down.
    this.text.replaceChildren(
      ...page.paragraphs.map((line, index) => {
        const paragraph = el('p', 'story-paragraph');
        if (index === 0) {
          const cap = el('span', 'story-dropcap', line.charAt(0));
          cap.setAttribute('aria-hidden', 'true');
          paragraph.append(cap, document.createTextNode(line.slice(1)));
        } else {
          paragraph.textContent = line;
        }
        return paragraph;
      })
    );

    this.dots.replaceChildren(
      ...PAGES.map((_, index) => {
        const dot = el('span', `story-dot${index === this.page ? ' is-active' : ''}`);
        if (index < this.page) dot.classList.add('is-done');
        return dot;
      })
    );

    const last = this.page === PAGES.length - 1;
    this.nextBtn.textContent = last ? 'Design your farmer' : 'Continue';
    this.nextBtn.classList.toggle('is-begin', last);
    this.backBtn.classList.toggle('is-hidden', this.page === 0);
    this.keyHint.textContent = last ? 'Enter to begin' : 'Enter to continue';

    mountStoryArt(this.art, page.art);

    this.copy.classList.remove('story-anim');
    void this.copy.offsetWidth;
    this.copy.classList.add('story-anim');
    this.copy.scrollTop = 0;

    if (this.autoBtn.getAttribute('aria-pressed') === 'true') {
      this.startAuto();
    }
    if (this.voiceBtn?.getAttribute('aria-pressed') === 'true') {
      this.speakPage();
    }
  }

  private finish(): void {
    this.cleanup();
    this.root?.remove();
    this.root = null;
    this.onDone();
  }

  private cleanup(): void {
    this.stopAuto();
    stopStoryArt();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = undefined;
    }
  }
}
