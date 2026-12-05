package com.fraudguard.configuration.dto;

import com.fasterxml.jackson.core.*;
import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import java.io.IOException;

/** Preserve exact decimal input without changing Jackson behavior in other modules. */
public class ExactJsonNodeDeserializer extends JsonDeserializer<JsonNode> {
    @Override
    public JsonNode deserialize(JsonParser parser, DeserializationContext context) throws IOException {
        return read(parser,0,new int[]{0});
    }
    private JsonNode read(JsonParser parser,int depth,int[] count) throws IOException {
        if (depth>20 || ++count[0]>50000) throw JsonMappingException.from(parser,"Configuration JSON exceeds technical limits");
        if (parser.currentToken()==null) throw JsonMappingException.from(parser,"Incomplete JSON value");
        return switch (parser.currentToken()) {
            case START_OBJECT -> {
                ObjectNode result=JsonNodeFactory.instance.objectNode();
                while (parser.nextToken()!=JsonToken.END_OBJECT) {
                    if (parser.currentToken()!=JsonToken.FIELD_NAME) throw JsonMappingException.from(parser,"Invalid JSON object");
                    String name=parser.currentName();
                    if (result.has(name)) throw JsonMappingException.from(parser,"Duplicate JSON property");
                    parser.nextToken(); result.set(name,read(parser,depth+1,count));
                }
                yield result;
            }
            case START_ARRAY -> {
                ArrayNode result=JsonNodeFactory.instance.arrayNode();
                while (parser.nextToken()!=JsonToken.END_ARRAY) result.add(read(parser,depth+1,count));
                yield result;
            }
            case VALUE_NUMBER_INT -> BigIntegerNode.valueOf(parser.getBigIntegerValue());
            case VALUE_NUMBER_FLOAT -> DecimalNode.valueOf(parser.getDecimalValue());
            case VALUE_STRING -> TextNode.valueOf(parser.getText());
            case VALUE_TRUE -> BooleanNode.TRUE;
            case VALUE_FALSE -> BooleanNode.FALSE;
            case VALUE_NULL -> NullNode.instance;
            default -> throw JsonMappingException.from(parser,"Invalid JSON value");
        };
    }
}
