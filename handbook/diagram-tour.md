<script setup>
import reservationTypes from '../docs/previews/class-reservations.png';
import oneReservation from '../docs/previews/object-reservation.png';
import pickupSteps from '../docs/previews/activity.png';
import lockerDoor from '../docs/previews/state-locker-door.png';
import lookupMessages from '../docs/previews/sequence.png';
import coldStorage from '../docs/previews/timing-categorical.png';
</script>

# Tour the diagrams Inkstick supports

A parcel locker can be described in several useful ways. A customer
wants to know whether they can collect a parcel. A developer wants to know
which service checks the pickup code. A maintainer wants to know what keeps
the door locked. Each question calls for a view that makes the answer easy
to see.

The **Unified Modeling Language (UML)** gives people conventions for
drawing and reading many of these views. Look for the diagram's name
before interpreting its marks. A hollow triangle in a Class view points
to a more general type. An arrow on a Sequence lifeline points to the
receiver of a message. A Flowchart also uses boxes and arrows to describe
a procedure and is a separate notation. This tour covers the views you
can draw with Inkstick. [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1)

## Describe what the system contains

Start by deciding whether you want to describe the rules for any account
or show one account as it exists right now. In the first drawing, find
**Pickup account** and read `0..*` beside **Parcel reservation**. It says
one account can hold zero or more reservations.

<DiagramFigure :src="reservationTypes"
  alt="Class boxes for Pickup account, Parcel reservation and Priority reservation. The holds line has a count of zero or more at Parcel reservation."
  caption="Class describes the rule. A pickup account may hold zero or more reservations." />

In the second drawing, read the names above the values. The account
`acct42` is linked to the reservation `r17`. This particular snapshot shows
one link. The number allowed by the model comes from the Class view.

<DiagramFigure :src="oneReservation" :width="540"
  alt="Two named objects, acct42 and r17, contain values and are joined by a link."
  caption="Object shows an example of the rule with named objects and actual values." />

| If your question is… | Choose | Look for |
| --- | --- | --- |
| What information does a reservation hold, and how is it related to an account? | [Class](./class.md) | Type names, member rows and counts at the ends of association lines. |
| What does this particular reservation look like right now? | [Object](./object.md) | Named instances, their values and links. |
| Where is a definition grouped, and who uses it from outside? | [Package](./package.md) | Tabbed frames and lines that cross their boundaries. |
| Which software unit offers the pickup contract? | [Component](./component.md) | Component boxes and their provided or required interfaces. |
| Where does a public input go inside the sorter? | [Composite Structure](./composite-structure.md) | Small port squares, nested parts and connectors. |
| Which computer or runtime hosts this software? | [Deployment](./deployment.md) | Devices or execution environments with artifacts inside. |
| Which UML elements can our team label Audited? | [Profile](./profile.md) | Stereotypes and Extension lines to the UML types they can label. |

## Describe what happens

An Activity diagram follows the work. Start at the filled dot and read
the choices at the diamond. When the code is valid, the workflow opens the
locker. In the State view, start at **Locked**. The arrow to **Door open**
names an event and the condition for the door to change state. The locker
can stay locked while waiting for the event.

<DiagramFigure :src="pickupSteps" :width="460"
  alt="The pickup workflow branches on whether the code is valid. One path opens the locker and another asks for another code."
  caption="Activity follows the actions and the branch a pickup attempt takes." />

<DiagramFigure :src="lockerDoor" :width="470"
  alt="An event labeled scan with a code active condition takes the door from Locked to Door open. A close-door event goes back."
  caption="State shows what condition the door is in and what can change it." />

| If your question is… | Choose | Look for |
| --- | --- | --- |
| What can a recipient accomplish at the locker? | [Use Case](./use-case.md) | An actor outside the system boundary linked to a goal inside it. |
| What work happens after the scan, and where do paths split or rejoin? | [Activity](./activity.md) | Action boxes, flow arrows, diamonds and fork or join bars. |
| What condition does the door stay in until the next event? | [State](./state.md) | Named states and transitions labeled with events and sometimes conditions. |
| How do I sketch a procedure for checking a barcode? | [Flowchart](./flowchart.md) | Process boxes, decision diamonds and labeled paths. |

## Describe who interacts, in what order, or when

A Sequence diagram answers questions about a conversation. Start at the
topmost arrow, then move down. This one shows the lookup before the reply.
The white space between the arrows leaves the elapsed time unspecified.

<DiagramFigure :src="lookupMessages" :width="420"
  alt="A lookup arrow goes from Reader to Library above a dashed reply pointing from Library to Reader."
  caption="Sequence shows order. Read the lookup before the reply." />

In a Timing diagram, find a track and follow it to a vertical change.
Read the time below that change from the ruler. Here the door contact
opens at 0 and closes at 3 on the diagram's scale.

<DiagramFigure :src="coldStorage"
  alt="The cold storage chart has a Compressor track, a Door contact track and a ruler. Door contact rises to Open at 0 and returns to Closed at 3."
  caption="Timing shows when a change happens. The ruler gives each change a time." />

| If your question is… | Choose | Look for |
| --- | --- | --- |
| Who asks the library for an item, and what comes back first? | [Sequence](./sequence.md) | Participants at the top and messages in descending order. |
| Which participants exchange messages across these connections? | [Communication](./communication.md) | Collaborators linked by arrows labeled with sequence expressions. |
| Which whole exchange happens after the lookup, and when do we retry it? | [Interaction Overview](./interaction-overview.md) | Interaction reference boxes joined by flows with branch conditions. |
| When did the door contact change, and how long did it stay open? | [Timing](./timing.md) | Tracks aligned to a time ruler. |

## Which view would you choose?

1. Someone asks, “What should the locker do after an invalid scan?” Then
   they ask, “Does the door stay locked while we wait for another scan?”
   Which picture would you use for each?
2. A teammate knows the reply came after the request, but needs to read
   how much time passed before a status change. Which view would help?

::: details Check your choices

1. Use Activity to follow the work after the scan, including asking for
   another code. Use State to show what keeps the door locked and which
   event allows it to open.
2. Use Timing. Read the times on the ruler at the request and the change
   and subtract them. Sequence gives you the order of the messages.

:::

Next, [follow one parcel pickup through several diagrams](./one-system-several-diagrams.md).
For input formats and supported features, consult
[Coverage and troubleshooting](./coverage.md).
