diagram state
[*] --> Locked
state "Door open" as Open
Locked --> Open : scan [code active] / unlock
Open --> Locked : close door / lock
