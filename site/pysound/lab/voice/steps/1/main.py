NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def name(note):
    """60 is C4, the middle C; 69 is A4, 440 Hz."""
    return f"{NAMES[note % 12]}{note // 12 - 1}"


def receive(status, data1=0, data2=0):
    """A MIDI message: a status byte, then one or two data bytes."""
    kind = status >> 4                     # the first four bits: what it is
    channel = (status & 0x0F) + 1          # the last four: the channel, 1 to 16
    if kind == 0x9 and data2 > 0:
        return f"note on   {name(data1):4} velocity {data2}   channel {channel}"
    if kind in (0x8, 0x9):                 # a note on with velocity 0 is a note off
        return f"note off  {name(data1):4}"
    if kind == 0xB:
        return f"control   {data1} = {data2}"
    if kind == 0xE:
        return f"pitch bend {(data2 << 7 | data1) - 8192}"
    return "other"
