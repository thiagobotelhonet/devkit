/*
 * O que o TextCleaning.IsStorable da API recusa: caractere de controle (U+0000 a U+001F e U+007F a U+009F, tab e
 * quebra de linha inclusive), surrogate solto e os não caracteres U+FFFE e U+FFFF. Com a flag u, o par de surrogates
 * de um emoji é um caractere só e passa; o \p{Cs} pega só o solto.
 */
const unstorableCharacter = /[\p{Cc}\p{Cs}\uFFFE\uFFFF]/u

export const isStorable = (text: string) => !unstorableCharacter.test(text)

export const unstorableMessage =
  "Há caracteres que não podem ser gravados, como a tabulação."
