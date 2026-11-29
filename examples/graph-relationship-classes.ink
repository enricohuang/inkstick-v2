<style>
.priority { Arrow { HeadColor #7652a1; } }
.retention { Arrow { HeadColor #378668; } }
</style>

class FrontDesk
class Records
class Storage

FrontDesk --> Records <<priority>><<retention>>: File a replacement record
Records --> Storage <<retention>><<priority>>: Store the new entry
FrontDesk ..> Storage [[https://example.org/records]] <<retention>>: Refer to archive index

<style>
.retention { Arrow { HeadColor #a45832; } }
</style>

Storage --> FrontDesk <<retention>>: Confirm retention
