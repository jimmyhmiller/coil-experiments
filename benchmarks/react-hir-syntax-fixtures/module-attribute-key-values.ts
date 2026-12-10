class PrivateFields { #field; }
import "one" with {constructor:"text", "":"empty", "\0":"nul", "\ud800":"first", "\ud801":"second"};
import "two" with {type:"json"};
import "three" assert {"\x74ype":"json"};
