title Review a shipment request
(*) --> if "Release approved?" as approved then
-->[yes] "Authorize the shipment"
--> "Record the decision" as record
else
-->[no] "Request more evidence"
--> record
end if
record --> (*)
