[*] --> Locked
Locked : entry / secure door
state Pickup {
  [*] --> Check
  state "Door open" as Open
  Check --> Open : scan [code active] / unlock
  Open --> [*] : close door
}
Locked --> Pickup : pickup requested
Pickup --> [*] : complete
