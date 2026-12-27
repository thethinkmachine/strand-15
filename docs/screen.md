# The screen and the keyboard

**Draft 0.9.** Anything here can still change. It is settled when it says 1.0.

A Turing machine has no screen. It has tapes with symbols on them. This page says how a program writes a picture on a tape, and what numbers it is given when somebody presses a key. A program that keeps to it needs to know nothing about the app it runs in, and the app needs to know nothing about the program.

In this page a *reader* is whatever shows the picture: a website, AutomataStudio, or something you write.

## The five rules

1. **The picture depends only on what is on the tape.** The time, the computer and the app make no difference. The same tape is the same picture, so a run can be stepped back, repeated and tested.
2. **Commands 0 to 13 have a fixed number of numbers after them.**
3. **Every command from 14 on is followed by a count, and then by that many numbers.** A reader that does not know the command skips them.
4. **A command never changes its meaning.** Something new gets a new number. Numbers from 1000 on are never given out: use them for anything of your own. Nor are 32 to 126, [which are letters](#a-tape-that-is-not-for-a-screen).
5. **There is one keyboard**, the same for every program.

## A first picture

```c
#width 16
void main() {
    out(1); out(32); out(20);                          // the size: 32 by 20
    out(2); out(9);                                    // draw in colour 9, blue
    out(6); out(0); out(0); out(32); out(20);          // a box over all of it
    out(2); out(6);                                    // colour 6, yellow
    out(6); out(4); out(5); out(8); out(6);            // a box at 4, 5, 8 wide and 6 high
    out(0);                                            // show it
}
```

`out(6)` writes `0000000000000110;` on the output tape, which is `110;` with zeros in front. The whole picture is a row of such numbers.

All the games in `programs` are made this way. `snake.c` draws only what has changed, `tunnel.c` paints boxes from far to near, `city.c` moves a view over shapes, and `rogue.c` is made of text.

## Numbers on the tape

- A number is written in binary, the highest bit first, with `;` after it. `110;` is 6.
- `;` with no bits before it is not a number, and is passed over.
- A number over 1,000,000,000 counts as 1,000,000,000.
- The first number is a command. After it come the numbers that belong to it, and then the next command.
- A command does nothing until its last number has been written.
- Any other symbol ends a number that has no `;` yet, and that number is lost. Five symbols do more: see [the pen](#the-pen).

## Commands

`x` counts from the left and `y` from the top, both from 0.

| | Command | Numbers after it | What it does |
| --- | --- | --- | --- |
| 0 | **Show** | | Shows what has been drawn |
| 1 | **Size** | width, height | A new, empty picture of that size |
| 2 | **Colour** | which | What to draw with from now on |
| 3 | **Mix** | which, red, green, blue | Makes a colour, or changes one. Red, green and blue go up to 255 |
| 4 | **Clear** | | Empties the picture |
| 5 | **Dot** | x, y | One square |
| 6 | **Box** | x, y, width, height | A filled box |
| 7 | **Line** | x, y, to x, to y | A line, both ends included |
| 8 | **Number** | x, y, number | The number in small digits |
| 9 | **Letter** | x, y, letter code | One small letter |
| 10 | **Shape** | which, width, height | Keeps what is drawn next as a shape, and does not draw it yet |
| 11 | **End** | | The end of the shape |
| 12 | **Place** | which, x, y, turn | Draws a shape. The turn is 0 as it is, 1 mirrored, 2 upside down, 3 both |
| 13 | **View** | x, y | What is at the top left from now on |
| 14 | **Pixels** | *count*, x, y, width, height, order, colours | A block of colours |
| 15 | **Text** | *count*, letter codes | Adds letters to the page of text |
| 16 | **Pace** | *count*, milliseconds | The least time from one show to the next |
| 17 | **Pointer** | *count*, 1 or 0 | Whether the program wants to hear of [a mouse](#a-mouse) |

### Show

Until a program has said `show`, a reader shows the picture and the text as they are being made. After the first `show`, it shows them only as they were at the last one, so nobody sees half a picture.

Drawing goes on where it was. `show` does not empty anything.

### Size

A size of 0 either way is passed over, and one over 1024 counts as 1024. The colour, the view and the shapes stay as they were.

A picture with no size can be drawn on from −512 to 511 each way, and is as big as what is on it, with one empty square on every side. What was drawn and then rubbed out still counts. Drawing with colour 0 makes it no bigger.

### Colours

| | | | | | |
| --- | --- | --- | --- | --- | --- |
| 0 | nothing: it rubs out | 1 | black `#0f1115` | 2 | white `#f8f9fb` |
| 3 | gray `#8a91a0` | 4 | red `#e5484d` | 5 | orange `#f5883e` |
| 6 | yellow `#f7ce46` | 7 | green `#46a758` | 8 | cyan `#3dc6d9` |
| 9 | blue `#3e7bfa` | 10 | purple `#8e5cf7` | 11 | pink `#ec5fa4` |
| 12 | brown `#8d5f3c` | | | | |

A program starts with colour 2. `mix` can change any colour but 0, and make new ones up to 65535. A colour that nobody made is nothing, like 0. Mixing changes what is drawn afterwards, not what is already there. A square with nothing on it is transparent.

### Lines

A line from `x1, y1` to `x2, y2` has `n + 1` squares, where `n` is the larger of the two distances. Square `i`, from 0 to `n`, is at

```
x = floor(x1 + (x2 - x1) * i / n + 1/2)
y = floor(y1 + (y2 - y1) * i / n + 1/2)
```

A half is always rounded up, which is not what every language's `round` does. With `n` = 0 it is one square.

### Numbers and letters

A letter is 3 squares wide and 5 high, and the next digit of a number starts 4 further on. These are the letters from code 32, the space, to 95. Each has five digits, one for each row from the top, and in a row 4 is the left square, 2 the middle one and 1 the right one.

```
00000 22202 55000 57575 76372 51245 25257 22000 12221 42224 05250 02720 00024 00700 00002 11244
75557 26227 71747 71317 55711 74717 74757 71222 75757 75717 02020 02024 12421 07070 42124 71202
75747 25755 65656 34443 65556 74647 74644 34553 55755 72227 11152 55655 44447 57755 65555 25552
65644 25563 65655 34216 72222 55557 55552 55775 55255 55222 71247 64446 44211 31113 25000 00007
```

Small letters, 97 to 122, are drawn as capitals. Any other code draws nothing.

### Shapes

A shape is drawn once and placed often: a tree, a car, a letter of your own.

- Between `shape` and `end`, everything that draws goes into the shape. `size`, `mix`, `clear`, `show`, `view`, `text`, `pace` and `pointer` do what they always do, at once.
- In a shape, `colour` is the shape's own. A shape starts with no colour, and what has none is drawn in the colour the shape is placed in. `colour` 0 goes back to that.
- The width and height say where a mirrored shape lands. They do not cut anything off.
- A shape can place other shapes, up to six deep, counting the one that is placed on the picture as the first. One deeper than that is not drawn. A shape is looked up when it is placed, so changing one changes what is placed after that.
- Making a shape again replaces it. Placing one that does not exist does nothing. A `shape` before the `end` of another one ends that one.

### View

The view is taken away from every `x` and `y` that is drawn afterwards. What is already there stays.

**It is also how something slides off the left or the top.** A program has no numbers below 0. Set the view to 64, 64 and add 64 to every place, and 63 is one square off the edge.

### Pixels

`14, count, x, y, width, height, order,` and then a number for each square. The count is 5 more than the number of squares.

- Order 1 goes column by column, each from the top. Any other goes row by row, each from the left; write 0.
- A colour is five bits of red, six of green and five of blue: `red*2048 + green*32 + blue`. Only the lowest 16 bits count. Each part is stretched to 255 and rounded to the nearest: `red*255/31`, `green*255/63`, `blue*255/31`.
- With too few colours the rest of the squares stay as they were, and what is too many is passed over. So is everything after 1,048,576 colours.
- A count has to fit in a word. On a 16-bit machine a big picture goes in several blocks.

Every square costs the machine hundreds of moves. A box costs about as much as one square, however big it is, so draw with boxes and shapes when you can, and only what has changed.

### Text

`15, count,` and then the letters, by their Unicode numbers. They have no x and y: **text is a page of its own, under the picture**, or alone when there is no picture. Each command goes on where the last one stopped. 10 is a new line, 12 starts an empty page, and 8 rubs out the last letter. It does nothing on an empty page or after a new line. Other codes under 32 are passed over, and so are 55296 to 57343, which are only halves of letters, and everything over 1,114,111. A page is shown with letters of one width, at any size the reader likes, and `clear` and `size` do not empty it. For letters in the picture, use `letter`.

A page has no greatest length, but a reader may show only the last 20,000 letters of it.

```c
out(15); out(6); say("HELLO\n");
```

`say` writes only the letters, so it needs the 15 and the count in front. `print` writes bare symbols, and does not belong on a screen.

### Pace

`16, 1, 50` asks for at least 50 milliseconds from one `show` to the next, so at most 20 pictures a second. The reader holds the machine at the `show`, so no picture is passed over because the machine is fast. It is for a run that is being watched; a test or a run to the end takes no notice of it. It changes when a picture is seen and never what is on it. Over 10,000 counts as 10,000, and 0 is no wait, which is also how a program starts.

A program that says no pace runs as fast as the reader lets it, and [waits for each key](#the-keyboard).

### Counts

A known command with too few numbers does nothing. Numbers that a command has no use for are passed over, so a command can be given more of them later.

## The pen

A small machine made by hand can draw without numbers. Five symbols move a pen, which starts at 0, 0:

| Symbol | What the pen does |
| --- | --- |
| `*` | colours the square it is on |
| `>` `<` `^` `v` | moves one square right, left, up or down |

`*v*v*>*>*` is an L. The pen draws in the colour set by `colour`, and the view moves it like everything else. In a shape it starts at 0, 0, and after the `end` it is back where it was.

## The keyboard

A program asks for a key by reading its input, and waits until there is one. Each key is one number, written like every other: Up is `100;`.

| Key | Number |
| --- | --- |
| nothing is pressed, in a program with a pace | 0 |
| Left | 1 |
| Right | 2 |
| Up | 4 |
| Down | 8 |
| Space | 16 |
| Enter | 32 |
| Backspace | 127 |
| Escape | 128 |
| Tab | 129 |
| a mouse, only if [the program asked](#a-mouse) | 130, and then x, y and 1 or 0 |
| a digit | 48 to 57 |
| a letter | 97 to 122, always as a small letter |
| any other character | its Unicode number, if it is over 32 and not in this table |

- **In a program with a pace, only the arrows and Space can be held.** One that is down is given each time the program asks. **Every other key is given once for each press**, however long it stays down, or Enter would start something and stop it again.
- A program with no pace is given a key once for each press as well. A reader may repeat a key that stays down, as keyboards do.
- A reader may add up the arrows and Space that are held down together. That is 31 at most, so it is never another key. Test for one with `key & 1`.
- **A program that has set a `pace` goes on by itself**: when it asks for a key and there is none to give, it is given 0. A program with no pace, or a pace of 0, waits until a key is pressed. So a game that moves sets a pace, and chess does not.
- When there will be no more keys the input ends, and `in()` is `EOF`.
- A run is the one it would have been with all its keys typed before it started.

### Typing

Because Space is 16 and Enter is 32, a program that takes typed text turns them into a space and a new line itself. It also writes each letter it is given, or nobody sees what they type, and `15, 1, 8` or a plain 8 takes one back.

A text that is pasted, or comes from a file, is typed key by key: a space is 16, a new line 32, and a capital keeps its own number. A program should not need capitals, because a key is always a small letter.

Not every reader has every key. A reader may keep Escape and Tab for itself, because Escape is often the way out of a program and Tab the way to the next button. So **no program may need Escape or Tab**: whatever they do, another key must do as well.

### A mouse

A reader need not have a mouse. One without it passes the command over, so a program can always be used with the keys as well.

`17, 1, 1` says that the program wants to hear of a mouse, and `17, 1, 0` that it no longer does. A program that did not ask is sent nothing about one.

The mouse is the key 130 and three more numbers: `x`, `y`, and 1 while the button is down or 0 when it is let go. A finger is the same.

- **The four numbers belong together.** Nothing comes between them, neither another key nor the 0 for nothing pressed.
- `x` and `y` are a square of the picture, counted from its top left corner. The view does not change them. A mouse outside the picture is on the nearest square of it. On a picture with no size there is no mouse.
- One is sent when the button goes down on the picture, one when the mouse has moved to another square with the button down, and one when the button is let go, wherever that is.
- A reader may leave out moves that the program has no time for. **It never leaves out the end of a press it has sent**, also when the window loses the mouse.

## Limits

These are the same for every reader, or the same tape could be two pictures.

| | |
| --- | --- |
| Size of a picture | 1024 × 1024 |
| Colours | numbers 1 to 65535 |
| Shapes | 4096. The `shape` command for one more does nothing, so what follows goes where it would have gone without it |
| Parts of a shape | 20,000. What comes after is dropped |
| Shapes inside shapes | 6 deep |
| Work of one command | 4,194,304, which is four of the largest pictures |

The work is counted like this. Everything drawn is a part: a dot, a box, a line, a number, a letter, a block of pixels or a placed shape. A part counts as 8, and as 1 more for every square of the picture it fills, a square filled twice counting twice. Rubbing out counts like filling. On a picture with no size, every square from −512 to 511 counts, whether anything was drawn there before or not. A `place` counts as 8 even when its shape does not exist or is too deep. A part is begun only while the work so far is under the limit, and one that is begun is finished.

No tape may make a reader crash or hang, whatever is on it.

## In a machine file

These two lines give a machine this screen and this keyboard in AutomataStudio 4.1. For STRAND-15, tape 10 is the output, tape 9 the input, and `Input and Output/read` the state that reads it.

```
show tape 10 as "Screen", a drawing
keys to tape 9 at "Input and Output/read", up as "100;", down as "1000;", left as "1;", right as "10;", space as "10000;", enter as "100000;", backspace as "1111111;", escape as "10000000;", tab as "10000001;", mouse as "10000010;", nothing as "0;", "!" as "100001;", "\"" as "100010;", "#" as "100011;", "$" as "100100;", "%" as "100101;", "&" as "100110;", "'" as "100111;", "(" as "101000;", ")" as "101001;", "*" as "101010;", "+" as "101011;", "," as "101100;", "-" as "101101;", "." as "101110;", "/" as "101111;", "0" as "110000;", "1" as "110001;", "2" as "110010;", "3" as "110011;", "4" as "110100;", "5" as "110101;", "6" as "110110;", "7" as "110111;", "8" as "111000;", "9" as "111001;", ":" as "111010;", ";" as "111011;", "<" as "111100;", "=" as "111101;", ">" as "111110;", "?" as "111111;", "@" as "1000000;", "[" as "1011011;", "\\" as "1011100;", "]" as "1011101;", "^" as "1011110;", "_" as "1011111;", "`" as "1100000;", "a" as "1100001;", "b" as "1100010;", "c" as "1100011;", "d" as "1100100;", "e" as "1100101;", "f" as "1100110;", "g" as "1100111;", "h" as "1101000;", "i" as "1101001;", "j" as "1101010;", "k" as "1101011;", "l" as "1101100;", "m" as "1101101;", "n" as "1101110;", "o" as "1101111;", "p" as "1110000;", "q" as "1110001;", "r" as "1110010;", "s" as "1110011;", "t" as "1110100;", "u" as "1110101;", "v" as "1110110;", "w" as "1110111;", "x" as "1111000;", "y" as "1111001;", "z" as "1111010;", "{" as "1111011;", "|" as "1111100;", "}" as "1111101;", "~" as "1111110;"
```

They are the same for every program. `strand15 image --screen -o strand15-screen.automasm` writes the machine with them. [The shipped file](../machine/strand15.automasm) does not have them yet, because AutomataStudio 4.0 cannot open a file that does.

## A tape that is not for a screen

Many programs print letters and nothing else, `72;73;` for HI. They stay as they are. No command has a number from 32 to 126, so **a tape whose first number is one of those is not for a screen, but plain text**.

- All of its numbers are letters of the page of text, as after a [`text`](#text) command: 10 is a new line, 12 starts an empty page and 8 rubs out.
- Nothing in it is a command, whatever comes later, and the pen does not draw.
- The first number decides, once and for all. The one exception is a tape on which the pen has moved or drawn before that number: it is a drawing.
- **The text cannot begin with a new line.** 10 is the command `shape`, and 12 is `place`. Begin with a letter or a space.

Most of the lab programs and the small operating system `os.c` are like that.

A program that prints bare numbers, such as a list of primes, cannot be told from a drawing. It runs, and its output is on the tape, but it makes no sense as a picture.

## Left for later

Sound, a mouse that moves with no button down, letters larger than these, machines without a tape, and numbers written in another way, such as the lowest bit first. Each can be added without changing anything above.
