/* The lessons Odalys teaches. The runner is in js/ui.js ("LESSONS").

   A lesson is a list of steps. Each step sets up a position (fen), or goes on
   from the one before, and says something. What the student does:
     (nothing)  read it, then Next. arrows and mark show things on the board.
     tap        tap these squares, in order.
     stars      move the pieces to pick up every star. Only the student moves.
     find       play one of these moves. "also" lists moves that are good too,
                but not the point. wrong gives an answer to a particular slip.
     mate       any checkmate will do.
     open       other moves are just as good here, so an unexpected one is
                answered kindly, not as a mistake (a whole lesson can be open).
     play       play on against Stockfish until 'mate' or 'promote', within
                limit moves.
   good is said on success. reply is the opponent's answer, one move or a move
   for each find, after which the lesson goes on by itself.
   Every position is checked by tools/check-lessons.js. */
'use strict';
(function (root) {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const CHAPTERS = [
    {
      id: 'pieces', name: 'The board and the pieces', about: 'Start here if you are new.',
      lessons: [
        { id: 'board', name: 'The board', steps: [
          { fen: START, say: 'Good evening. I am Odalys, and this is a chessboard. Sixty-four squares, two armies, and one rule above all: look after your king.' },
          { fen: '8/8/8/8/8/8/8/8 w - - 0 1', say: 'Every square has a name. The letter comes from the column and the number from the row. This one is e4.', arrows: ['e1e4', 'a4e4'], mark: ['e4'] },
          { say: 'Your turn. Tap the square e4.', tap: ['e4'], good: 'Just so. The center of the board. You will hear that name a great deal.' },
          { say: 'Now tap b7, and then g2.', tap: ['b7', 'g2'], good: 'Good. You can already read a chess book, or at least a map.' },
          { fen: START, say: 'At the start, each queen stands on her own color. The white queen is on a light square, the black queen on a dark one. Tap the white queen.', tap: ['d1'], good: 'There she is. The king stands beside her, on e1. White always moves first.' },
        ] },
        { id: 'rook', name: 'The rook', steps: [
          { fen: '8/8/8/8/8/8/8/R7 w - - 0 1', say: 'A rook goes in straight lines, as far as it likes. Up, down or sideways. Collect the star.', stars: ['a6'], good: 'One long step. A rook does not dawdle.' },
          { fen: '8/8/8/8/3R4/8/8/8 w - - 0 1', say: 'It turns corners by making another move. Pick up all three.', stars: ['d8', 'h8', 'h2'], good: 'Excellent. Like walking around a house.' },
          { fen: '8/8/8/8/8/P7/8/R7 w - - 0 1', say: 'A rook cannot jump. Your own pawn is in the way here, so go around it.', stars: ['a8'], good: 'Around the pawn and up. Rooks love an open road.' },
          { fen: '8/3p4/8/8/8/8/8/3R4 w - - 0 1', say: 'To capture, move onto an enemy piece. It leaves the board and you take its square. Take the pawn.', find: ['d1d7'], good: 'Captured. You may only take one piece at a time, however hungry you are.' },
        ] },
        { id: 'bishop', name: 'The bishop', steps: [
          { fen: '8/8/8/8/8/8/8/2B5 w - - 0 1', say: 'A bishop moves on diagonals, as far as it likes. Collect the stars.', stars: ['h6', 'f8'], good: 'Slanting along. Very elegant.' },
          { fen: '8/8/8/8/8/8/8/2B2B2 w - - 0 1', say: 'You begin with two bishops. One lives on dark squares and one on light squares, and they never change. Which can reach each star?', stars: ['f4', 'b5'], good: 'Quite right. Between them they can see the whole board. They never meet.' },
          { fen: '8/6p1/8/8/3B4/8/1p6/8 w - - 0 1', say: 'Take both pawns.', stars: [], captures: 2, good: 'A bishop on a long diagonal is a fine thing. Remember that when you choose where to put yours.' },
        ] },
        { id: 'queen', name: 'The queen', steps: [
          { fen: '8/8/8/8/8/8/8/3Q4 w - - 0 1', say: 'The queen moves like a rook and a bishop together. She is the strongest piece you have.', stars: ['d5', 'g8', 'b8'], good: 'Three stars, no trouble at all.' },
          { fen: '8/1p5p/8/8/8/8/8/1Q6 w - - 0 1', say: 'She can choose. Take both pawns in two moves.', stars: [], captures: 2, limit: 2, good: 'Splendid. Because she is so valuable, look carefully before you send her anywhere. If she is taken, you will miss her.' },
        ] },
        { id: 'king', name: 'The king', steps: [
          { fen: '8/8/8/8/4K3/8/8/8 w - - 0 1', say: 'The king moves one square at a time, in any direction. He is not fast. He is important.', stars: ['e5', 'f6', 'g6'], good: 'One step, then one step. If he is trapped, the game is over.' },
          { fen: '8/8/8/8/4K3/8/r7/8 w - - 0 1', say: 'A king may never step onto a square an enemy piece attacks. The rook guards the whole second row. Get to e2? You cannot. Go to e3 instead, as near as you dare.', arrows: ['a2h2'], find: ['e4e3'], good: 'That is close enough. Two kings may never stand next to each other either.' },
        ] },
        { id: 'knight', name: 'The knight', steps: [
          { fen: '8/8/8/8/4N3/8/8/8 w - - 0 1', say: 'The knight moves in an L. Two squares one way, then one to the side. These are all its choices.', mark: ['d6', 'f6', 'g5', 'g3', 'f2', 'd2', 'c3', 'c5'] },
          { fen: '8/8/8/8/4N3/8/8/8 w - - 0 1', say: 'Try it. Collect both stars.', stars: ['f6', 'g8'], good: 'Did you notice? It lands on the other color every time.' },
          { fen: '8/8/8/8/8/8/PPP5/RNB5 w - - 0 1', say: 'The knight is the only piece that can jump over others. Hop out over your pawns.', stars: ['c3', 'd5'], good: 'Over the wall. That is why knights are often the first pieces to come out.' },
          { fen: '8/8/3p4/8/2N1p3/8/8/8 w - - 0 1', say: 'Take both pawns. Think in L shapes.', stars: [], captures: 2, limit: 2, good: 'Lovely. Everyone finds the knight hard at first. After this it is only practice.' },
        ] },
        { id: 'pawn', name: 'The pawn', steps: [
          { fen: '8/8/8/8/8/8/4P3/8 w - - 0 1', say: 'A pawn goes straight ahead, one square at a time. On its first move it may go two. Pick up the stars.', stars: ['e4', 'e5'], good: 'Forward only. A pawn never goes back, so think before you push.' },
          { fen: '8/8/8/3p1p2/4P3/8/8/8 w - - 0 1', say: 'Here is the odd part. A pawn captures one step diagonally. Take either pawn.', find: ['e4d5', 'e4f5'], good: 'Moves straight, takes slanted. It is the only piece that does both.' },
          { fen: '8/8/8/8/4p3/4P3/3P4/8 w - - 0 1', say: 'When something stands right in front of a pawn, it is stuck. Your e pawn cannot move here. Move the pawn that can.', find: ['d2d3', 'd2d4'], good: 'Good eyes. Two pawns nose to nose are blocked until something changes.' },
          { fen: '8/4P3/8/8/8/8/8/8 w - - 0 1', say: 'And now the reward. A pawn that reaches the far side becomes another piece, usually a queen. Do it.', find: ['e7e8q', 'e7e8r', 'e7e8b', 'e7e8n'], good: 'Magnificent. Every pawn you own is a queen who has not arrived yet.' },
        ] },
      ],
    },
    {
      id: 'rules', name: 'Check, mate and special moves', about: 'The rest of the rules.',
      lessons: [
        { id: 'values', name: 'What pieces are worth', steps: [
          { fen: '8/8/8/8/8/8/8/P1N1B1RQ w - - 0 1', say: 'To know a good trade, count. A pawn is worth 1. A knight or a bishop, 3. A rook, 5. The queen, 9. The king has no price.' },
          { fen: '4k3/8/8/3r1n2/4P3/8/8/4K3 w - - 0 1', say: 'Your pawn can take the rook or the knight. Choose the better one.', find: ['e4d5'], wrong: { e4f5: 'The knight is worth 3. The rook is worth 5. Look again.' }, hint: 'Count: which one is worth more?', good: 'Five beats three. Well counted.' },
          { fen: '4k3/8/4p3/3p3n/8/8/8/3QK3 w - - 0 1', open: true, say: 'Before you take something, ask who is guarding it. One black piece here is free. Which one?', find: ['d1h5'], wrong: { d1d5: 'The pawn on e6 would take your queen back. Nine points for one is a poor bargain.' }, hint: 'The pawn on e6 guards one of them.', good: 'Nobody was guarding the knight, so it was free. That one question will win you more games than any trick I know.' },
        ] },
        { id: 'check', name: 'Check', steps: [
          { fen: '4r1k1/8/8/1B6/8/8/3P1P2/3QKB2 w - - 0 1', say: 'When a king is attacked, that is check, and it must be answered at once. There are three ways. First, take the attacker. Use your bishop.', arrows: ['e8e1'], find: ['b5e8'], hint: 'The bishop on b5 can see the rook.', miss: 'That does answer the check. But this time, take the rook.', good: 'Gone. Taking is usually the nicest answer.' },
          { fen: '4r1k1/8/8/8/8/8/3P1P2/3QKB2 w - - 0 1', say: 'Second, block. Put something between the king and the attacker.', arrows: ['e8e1'], find: ['f1e2'], also: { d1e2: 'That blocks too, but the rook would take your queen. Block with something cheaper.' }, hint: 'The square e2 is in the way of the rook. Which piece is cheaper, the queen or the bishop?', good: 'A good solid block. You cannot block a knight, by the way. It jumps.' },
          { fen: '4r1k1/8/8/8/8/8/5P2/4K3 w - - 0 1', say: 'Third, run. Move the king off the line.', arrows: ['e8e1'], find: ['e1d1', 'e1d2', 'e1f1'], good: 'Safe. So: take, block or run. Whenever you hear "check", look at all three before you choose.' },
          { fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', open: true, say: 'Now you give check. Attack the black king with your rook.', find: ['a1a8'], good: 'Check. It is not winning by itself, but it makes them stop and answer you.' },
        ] },
        { id: 'mate', name: 'Checkmate', steps: [
          { fen: 'R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', say: 'If a king is in check and cannot take, block or run, it is checkmate, and the game is over. Here the black king is shut in by his own pawns.', arrows: ['a8g8'] },
          { fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', say: 'Your turn. Give checkmate in one move.', mate: true, find: ['a1a8'], hint: 'His pawns block his escape. Attack him along the back row.', good: 'Checkmate! Remember that picture. It is called the back-rank mate, and it has ended thousands of games.' },
          { fen: '7k/8/5K2/8/8/8/6Q1/8 w - - 0 1', say: 'Queens like to mate from right beside the king, guarded by a friend. Find it.', mate: true, find: ['g2g7'], hint: 'Your own king is guarding g7.', good: 'The queen steps up, and the king cannot take her because your king is watching.' },
          { fen: '6k1/8/6K1/8/8/8/8/3Q4 w - - 0 1', say: 'Once more. Mate in one.', mate: true, find: ['d1d8'], hint: 'Your king already covers f7, g7 and h7. What is left?', good: 'Three out of three. You now know how to win.' },
        ] },
        { id: 'stalemate', name: 'Stalemate', steps: [
          { fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', say: 'Careful now. It is Black to move. He is not in check, but he has no legal move at all. That is stalemate, and it is a draw. All that work for half a point.' },
          { fen: '7k/8/6K1/8/8/8/5Q2/8 w - - 0 1', say: 'You are winning easily. Give checkmate, and do not stalemate him.', mate: true, find: ['f2f8'], wrong: { f2f7: 'Stalemate! He is not in check and cannot move. A draw. This happens to everybody once.' }, hint: 'Make sure your move gives check.', good: 'Checkmate, not stalemate. When you are far ahead, always ask: does he still have a move?' },
        ] },
        { id: 'castling', name: 'Castling', steps: [
          { fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 1', open: true, say: 'Once in a game you may move two pieces at once. The king goes two squares toward a rook, and the rook hops over him. Move your king from e1 to g1.', find: ['e1g1'], hint: 'Pick up the king and put him on g1.', good: 'Castled. The king is tucked away and the rook has joined the game. I recommend it in nearly every game.' },
          { fen: '8/8/8/8/8/8/5PPP/4K2R w K - 0 1', say: 'The rules. Neither the king nor that rook may have moved before. Nothing may stand between them. And the king may not castle out of check, through check, or into check.' },
          { fen: '4k3/8/b7/8/8/8/PP3PPP/R3K2R w KQ - 0 1', open: true, say: 'Black\'s bishop guards f1, so the king may not pass over it. Castle on the other side, the long way.', arrows: ['a6f1'], find: ['e1c1'], hint: 'King to c1.', good: 'Long castling. The king still moves two squares. It is the rook who travels.' },
        ] },
        { id: 'promotion', name: 'Promotion', steps: [
          { fen: '8/P4k2/8/8/8/8/8/K7 w - - 0 1', open: true, say: 'You have seen a pawn become a queen. Do it again, with a king about.', find: ['a7a8q'], also: { a7a8r: 'A rook is good. A queen is better, when nothing speaks against it.' }, good: 'A new queen. You may have two, or three, or nine.' },
          { fen: '8/k1P5/2K5/8/8/8/8/8 w - - 0 1', say: 'Something does speak against it here. A queen on c8 would leave Black no move at all. Stalemate! Choose another piece.', find: ['c7c8r'], wrong: { c7c8q: 'Stalemate. He is not in check, and he has nowhere to go.' }, hint: 'Which piece is nearly as strong as a queen, but does not guard a6?', reply: 'a7a6', good: 'A rook, of all things.' },
          { say: 'He had to step to a6. Now finish it.', mate: true, find: ['c8a8'], hint: 'The rook can check along the side of the board.', good: 'Checkmate, with a rook where a queen would have failed. You will impress people with that one.' },
        ] },
        { id: 'enpassant', name: 'En passant', steps: [
          { fen: '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', say: 'The strangest rule in chess. Your pawn guards d6. Black would like to rush past it with a two-square jump, from d7 to d5.', arrows: ['d7d5'], mark: ['d6'] },
          { fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', open: true, say: 'He has done it. You may take that pawn as if it had moved only one square, but only right now, on the very next move. Go to d6.', find: ['e5d6'], hint: 'Move your pawn diagonally to d6, the square he skipped.', good: 'En passant. That is French for "in passing". Half the parlor does not believe this rule exists. Now you can tell them.' },
        ] },
      ],
    },
    {
      id: 'mates', name: 'Winning with checkmate', about: 'Finish the games you are winning.',
      lessons: [
        { id: 'ladder', name: 'The ladder', steps: [
          { fen: '8/8/8/3k4/8/8/8/RR4K1 w - - 0 1', open: true, say: 'Two rooks can climb the board like a ladder. One guards a row, the other checks on the next. First, guard the fourth row.', arrows: ['a1a4'], find: ['a1a4', 'b1b4'], hint: 'Put a rook on the fourth row, so the king cannot come down.', reply: { a1a4: 'd5c5', b1b4: 'd5c5' } },
          { fen: '8/8/8/2k5/R7/8/8/1R4K1 w - - 0 1', open: true, say: 'He comes to bother your rooks. No matter. Slide the rook that is near him to the far side, on the same row.', find: ['a4h4', 'a4g4'], also: { a4f4: 'That works. Farther is safer, but this will do.', a4e4: 'That is still guarding the row, but farther away is safer.' }, hint: 'Stay on the fourth row, but far from the king.', good: 'Same row, safe distance. Now for the climb.' },
          { fen: '3k4/7R/6R1/8/8/8/8/6K1 w - - 0 1', say: 'Near the top. One rook holds the seventh row. Use the other to give checkmate.', mate: true, find: ['g6g8'], hint: 'The rook on h7 keeps him on the back row. Check him there.', good: 'And that is the top of the ladder.' },
          { fen: '8/8/8/3k4/8/8/8/RR4K1 w - - 0 1', say: 'Now all of it yourself. I will move the black king, and I will not help you. Checkmate me.', play: 'mate', limit: 25, good: 'Up the ladder and off the top. You can win with two rooks whenever you please.' },
        ] },
        { id: 'queenmate', name: 'King and queen', steps: [
          { fen: '8/8/8/4k3/8/3Q4/8/4K3 w - - 0 1', say: 'A queen alone cannot give checkmate. She builds a box around the king and makes it smaller, and then your own king comes to help.' },
          { fen: '8/8/8/8/4k3/2Q5/8/4K3 b - - 0 1', say: 'The trick: keep your queen a knight\'s jump away from him. He is in a box. Each time he moves, copy his step with the queen, and the box shrinks.', arrows: ['c3e4'] },
          { fen: '7k/5Q2/8/8/8/8/8/K7 b - - 0 1', say: 'When he reaches the corner, stop. This is stalemate! Leave him two squares to shuffle between while you bring your king.' },
          { fen: '7k/4Q3/5K2/8/8/8/8/8 w - - 0 1', say: 'Like this, with your king beside him. Finish it.', mate: true, find: ['e7g7'], hint: 'Put the queen right next to him, guarded by your king.', good: 'Now you have seen the last picture. Let us play up to it.' },
          { fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', say: 'Your turn. Box, shrink, bring the king, mate. Mind the stalemate.', play: 'mate', limit: 35, good: 'That is a real skill. Every time you make a new queen, this is how the game ends.' },
        ] },
        { id: 'rookmate', name: 'King and rook', steps: [
          { fen: '8/8/8/4k3/8/8/4K3/7R w - - 0 1', say: 'Harder, and every serious player must know it. The rook makes the wall. Your king pushes.' },
          { fen: '4k3/8/4K3/8/8/8/8/7R w - - 0 1', say: 'When the kings stand face to face and he is at the edge, the rook gives checkmate.', mate: true, find: ['h1h8'], hint: 'Your king covers d7, e7 and f7. Check along the back row.', good: 'Face to face, then check. Remember that shape.' },
          { fen: '5k2/R7/4K3/8/8/8/8/8 w - - 0 1', open: true, say: 'Here your rook is the wall. He cannot leave the back row. Make a waiting move along the wall, and let him step in front of your king.', find: ['a7b7', 'a7c7'], also: { a7d7: 'Still a wall. But stay a little farther away.', a7a8: 'A check, but it opens the wall, and he slips out by g7. Wait one move first.' }, hint: 'Slide the rook one square along its row.', reply: 'f8e8' },
          { say: 'Face to face. You know this one.', mate: true, find: ['b7b8', 'c7c8'], hint: 'Rook to the back row.', good: 'Patience did that. He had to move, and every move was worse.' },
          { fen: '8/8/8/4k3/8/8/4K3/7R w - - 0 1', say: 'Now the whole thing. Do not hurry. You have fifty moves by the rules, and I shall not go easy on you.', play: 'mate', limit: 50, good: 'I am impressed, and I am not easily impressed. Many club players cannot do that.' },
        ] },
        { id: 'backrank', name: 'The back rank', steps: [
          { fen: '3r2k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1', say: 'His king is shut in by his own pawns, but a rook guards the back row. There is a way in, if you are brave.', find: ['e2e8'], hint: 'You have two pieces on the e file. He has one guard.', reply: 'd8e8' },
          { say: 'He had to take. And now?', mate: true, find: ['e1e8'], hint: 'Take back, with check.', good: 'Checkmate. You gave up your queen and won the game. That is called a sacrifice, and it feels wonderful.' },
          { fen: '2r3k1/5ppp/8/8/8/8/1R3PPP/6K1 w - - 0 1', open: true, say: 'It can happen to you too. Black wants to play his rook to c1, with checkmate. Give your king a little window to climb out of.', arrows: ['c8c1'], find: ['h2h3', 'g2g3'], also: { h2h4: 'A window, yes. One step is usually enough.', g2g4: 'A window, yes, though one step keeps your king warmer.', f2f3: 'That gives him f2 to run to. It will do.', f2f4: 'That gives him f2 to run to. It will do.', b2b1: 'That guards the row for now. But your rook is stuck there like a doorman. Make a window instead.', g1f1: 'That steps out of the trap for a moment. A window lasts longer.' }, hint: 'Move one of the pawns in front of your king.', good: 'A window. One small pawn move has saved more kings than all my advice put together.' },
        ] },
        { id: 'scholar', name: 'The four-move trick', steps: [
          { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 4', say: 'Somebody will try this on you, so learn it from both sides. The queen and bishop both aim at f7. Finish it.', mate: true, find: ['h5f7'], arrows: ['c4f7'], hint: 'f7 is guarded only by the king.', good: 'Scholar\'s mate. It wins quickly against people who have not seen it. You now have.' },
          { fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 3', say: 'Now you are Black, and it is coming at you. White threatens f7. Stop it, and bother the queen while you are at it.', find: ['g7g6'], also: { d8e7: 'That guards f7. Good. But a pawn could have chased the queen as well.', d8f6: 'That guards f7. Good. But a pawn could have chased the queen as well.', g8h6: 'That guards f7. A knight on the edge is a little lonely, though.' }, wrong: { g8f6: 'That attacks the queen, but she takes on f7, and it is checkmate. Look at the threat first.' }, hint: 'Which pawn can attack the queen and block her path?', reply: 'h5f3' },
          { say: 'She aims at f7 again from f3. Defend with a move that also brings out a piece.', find: ['g8f6'], also: { d8f6: 'It holds. But a knight belongs on f6.', g8h6: 'It holds. But f6 is a better home for a knight.', d8e7: 'It holds. But try to bring out a knight.', f7f5: 'That blocks her, and it is not bad at all. A knight would block her and join the game.' }, hint: 'A knight on f6 blocks the way to f7.', good: 'And now White\'s queen has moved twice for nothing, and you are ahead. That is what happens when you bring her out too early.' },
        ] },
      ],
    },
    {
      id: 'tactics', name: 'Tricks that win pieces', about: 'Forks, pins and other traps.',
      lessons: [
        { id: 'fork', name: 'The fork', steps: [
          { fen: 'r3k3/5ppp/8/1N6/8/8/5PPP/6K1 w - - 0 1', say: 'A fork is one piece attacking two at once. Your opponent can save only one. Find the square where your knight attacks both the king and the rook.', find: ['b5c7'], hint: 'From which square does a knight touch both a8 and e8?', reply: 'e8d7' },
          { say: 'He had to move his king. Collect your winnings.', find: ['c7a8'], good: 'A whole rook. Knights are the best forkers, because nobody sees them coming.' },
          { fen: '4k3/5ppp/8/2r1n3/8/3P4/5PPP/R5K1 w - - 0 1', say: 'Even a pawn can do it. Attack two pieces with one step.', find: ['d3d4'], hint: 'A pawn attacks the two squares diagonally in front of it.', good: 'The smallest piece on the board, and both of them must run from it.' },
          { fen: 'r3k3/5ppp/8/8/8/8/2Q2PPP/6K1 w - - 0 1', say: 'The queen forks in every direction. Give a check that also attacks the rook. Mind that the rook cannot take her.', find: ['c2c6', 'c2e4'], wrong: { c2a4: 'The rook would take her. It guards the whole a file. Attack it from a slant.' }, hint: 'Find a square on the long diagonal to a8 that also checks the king.', reply: 'e8d8' },
          { open: true, say: 'And take.', find: ['c6a8', 'e4a8'], good: 'Whenever you are about to move, look for a check that attacks something else too.' },
        ] },
        { id: 'pin', name: 'The pin', steps: [
          { fen: '4k3/1p3ppp/2n5/8/3P4/8/5PPP/5BK1 w - - 0 1', open: true, say: 'A pin freezes a piece. If a bishop stood on b5, the knight could not move, because his king would be in check. Pin it.', find: ['f1b5'], hint: 'Line up your bishop, his knight and his king.', good: 'Pinned. It is still on the board, but it can no longer do anything.' },
          { fen: '4k3/1p3ppp/2n5/1B6/3P4/8/5PPP/6K1 w - - 0 1', say: 'Now attack the pinned piece again, with something cheap. It cannot run.', find: ['d4d5'], wrong: { b5c6: 'He takes back with the pawn, and that is only an even trade. You can win the knight for less.' }, hint: 'Your pawn can attack c6.', good: 'He cannot move it and he cannot save it. Pin first, then pile on.' },
          { fen: '3qk3/5p1p/5n2/6B1/8/8/5PPP/6K1 w - - 0 1', say: 'This is a softer kind of pin. The knight may move, but if it does, your bishop takes the queen behind it. Even a legal move can be a bad one.', arrows: ['g5d8'] },
        ] },
        { id: 'skewer', name: 'The skewer', steps: [
          { fen: '4q3/8/8/4k3/8/8/8/R4K2 w - - 0 1', say: 'A skewer is a pin turned around. The important piece is in front, and when it moves, you take what was behind it. Check the king.', find: ['a1e1'], hint: 'The king and queen are on the same file.', reply: 'e5d6' },
          { say: 'The king stepped aside. What was behind him?', find: ['e1e8'], good: 'A queen for the price of one check. Look for pieces standing in a line.' },
          { fen: '7r/5p1p/8/4k3/8/8/5PPP/2B3K1 w - - 0 1', say: 'Bishops do it on the slant. Find the check.', find: ['c1b2'], hint: 'Which long diagonal runs through e5 and h8?', reply: 'e5e6' },
          { say: 'Go on.', find: ['b2h8'], good: 'Lines, always lines. A good player sees them before the pieces are on them.' },
        ] },
        { id: 'discovered', name: 'The hidden attack', steps: [
          { fen: '3qk3/5pp1/8/8/8/3B4/5PPP/3R2K1 w - - 0 1', say: 'Your bishop stands in front of your rook. If it steps away with check, the rook attacks the queen, and he has no time to save her.', find: ['d3b5'], hint: 'Move the bishop somewhere that gives check.', reply: 'e8e7' },
          { say: 'He answered the check. Now the rook.', find: ['d1d8'], good: 'That is a discovered attack. One piece moves, and another one does the work. It is like opening a curtain.' },
        ] },
        { id: 'exam', name: 'Mixed practice', steps: [
          { fen: '5rk1/2q2ppp/8/3N4/8/8/5PPP/3R2K1 w - - 0 1', say: 'In a real game nobody tells you what to look for. So I shall not either. Four positions. Find the best move for White.', find: ['d5c7'], hint: 'Before anything clever: is something simply free?', good: 'A free queen. Always check for gifts before looking for tricks.' },
          { fen: '6k1/3r1ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1', say: 'Number two.', find: ['e1e8'], hint: 'Look at his king. Does he have a window?', good: 'The back rank again. He forgot his window.' },
          { fen: '6k1/6pp/8/3q4/8/1P6/5PPP/5BK1 w - - 0 1', say: 'Number three. His queen looks strong there.', find: ['f1c4'], hint: 'His queen and his king are on the same diagonal.', good: 'Pinned, and guarded by your pawn. The best he can do is give her up for a bishop.' },
          { fen: '6k1/3q1p1p/8/8/4N3/8/5PPP/6K1 w - - 0 1', say: 'The last one.', find: ['e4f6'], hint: 'You have a knight. What are knights good at?', reply: 'g8g7' },
          { say: 'And collect.', find: ['f6d7'], good: 'Four out of four. You are not a beginner any more. I shall have to be careful.' },
        ] },
      ],
    },
    {
      id: 'openings', name: 'Starting a game well', about: 'The first ten moves.',
      lessons: [
        { id: 'principles', open: true, name: 'Four good habits', steps: [
          { fen: START, say: 'You do not need to memorize openings. You need four habits. The first: take the center with a pawn. Move the king\'s pawn or the queen\'s pawn two squares.', find: ['e2e4', 'd2d4'], hint: 'e4 or d4.', good: 'The first habit: a pawn in the center. It gives your pieces room.' },
          { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', say: 'The second: bring out knights and bishops, toward the center. Bring out a knight that also attacks something.', find: ['g1f3'], also: { b1c3: 'A fine developing move. The other knight would also attack the pawn on e5.' }, wrong: { d1h5: 'The queen, already? She will only be chased about. Knights first.' }, hint: 'Which knight can attack the pawn on e5?', reply: 'b8c6' },
          { say: 'He defends. Now a bishop. Put it where it does some good.', find: ['f1c4', 'f1b5'], also: { f1e2: 'Safe, if a little shy. Try somewhere more active.', f1d3: 'That blocks your own d pawn. Look farther along.' }, hint: 'Look down the diagonal from f1.', reply: { f1c4: 'f8c5', f1b5: 'f8c5' } },
          { say: 'The third habit: castle early. Your king is safer in the corner, and your rook wakes up.', find: ['e1g1'], hint: 'King from e1 to g1.', good: 'Four moves, and you are ready for anything.' },
          { fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 0 4', say: 'The fourth habit is something not to do. Do not move the same piece over and over while the others are asleep, and do not send the queen out alone. That is all. Center, pieces, castle, patience.' },
        ] },
        { id: 'italian', open: true, name: 'The Italian Game', steps: [
          { fen: START, say: 'Four hundred years old and still good. Begin with the king\'s pawn.', find: ['e2e4'], reply: 'e7e5' },
          { say: 'Attack his pawn with a knight.', find: ['g1f3'], reply: 'b8c6' },
          { say: 'Now the bishop, to look at f7, the weakest square in his camp.', find: ['f1c4'], hint: 'Bishop to c4.', reply: 'f8c5' },
          { say: 'That is the Italian Game. Now a quiet little move, c3. It gets ready to put a second pawn in the center.', find: ['c2c3'], reply: 'g8f6' },
          { say: 'Guard your e pawn, and open the way for your other bishop.', find: ['d2d3'], also: { d2d4: 'The bold version. It is good too. Today let us play the quiet one.', d1e2: 'It guards the pawn, but a pawn could do that job.', e1g1: 'Castling is nearly always good. But he may take on e4. Guard it first.' }, hint: 'Which pawn can guard e4?', reply: 'd7d6' },
          { say: 'And what do we do with the king?', find: ['e1g1'], hint: 'Habit number three.', good: 'You know the Italian Game. The mouse plays it too, by accident.' },
        ] },
        { id: 'queensgambit', open: true, name: 'The Queen\'s Gambit', steps: [
          { fen: START, say: 'A calmer sort of game. Begin with the queen\'s pawn.', find: ['d2d4'], reply: 'd7d5' },
          { say: 'Now offer him a pawn on the side, to pull his center pawn away.', find: ['c2c4'], hint: 'The c pawn, two squares.', reply: 'e7e6' },
          { say: 'He would rather keep his center. It was hardly a gift in any case. You could have won it back. Bring out the queen\'s knight.', find: ['b1c3'], also: { g1f3: 'Also very good. The other knight adds pressure on d5.' }, hint: 'The knight on b1 can attack d5.', reply: 'g8f6' },
          { say: 'Pin that knight to his queen.', find: ['c1g5'], hint: 'Your dark-squared bishop, all the way to g5.', reply: 'f8e7' },
          { say: 'He unpins. Support your center and let the other bishop out.', find: ['e2e3'], hint: 'A small step with the e pawn.', reply: 'e8g8' },
          { say: 'And the last sleeping knight.', find: ['g1f3'], good: 'A splendid position. World champions have played this for a hundred years, and none of them has worn it out.' },
        ] },
        { id: 'asblack', open: true, name: 'When you are Black', steps: [
          { fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', say: 'White moves first, but you can play the same good habits. Take your share of the center.', find: ['e7e5'], also: { c7c5: 'The Sicilian! A fighter\'s choice. For today, meet him in the middle.', e7e6: 'The French. Solid. For today, go one step further.', c7c6: 'The tortoise would approve. For today, meet him in the middle.', d7d5: 'The rabbit\'s favorite. For today, use the king\'s pawn.' }, hint: 'The king\'s pawn, two squares.', reply: 'g1f3' },
          { say: 'He attacks your pawn. Guard it, and bring out a piece at the same time.', find: ['b8c6'], also: { d7d6: 'That guards it. A knight would guard it and come out to play.', g8f6: 'You attack his pawn instead. Bold, and perfectly good. But try guarding yours.' }, wrong: { f7f6: 'That opens the door to your own king. Use a knight.' }, hint: 'Which knight can guard e5?', reply: 'f1c4' },
          { say: 'Copy a good idea when you see one.', find: ['f8c5', 'g8f6'], also: { f8e7: 'Safe and sensible. Try something a little more active.' }, hint: 'A bishop or a knight. Bring somebody out.', reply: { f8c5: 'e1g1', g8f6: 'd2d3' } },
          { fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 5 4', say: 'He has castled. Get ready to do the same. Which piece is still in the way?', find: ['g8f6'], also: { d7d6: 'A useful move. But to castle, the knight must come out.', g8e7: 'It clears the way. f6 is a better post.' }, hint: 'The knight on g8.', reply: 'd2d3' },
          { say: 'And now?', find: ['e8g8'], also: { d7d6: 'Very sensible. But you can castle this minute.' }, hint: 'You know what to do.', good: 'Safe, developed, and equal. Black has nothing to fear.' },
        ] },
      ],
    },
    {
      id: 'endgames', name: 'Endgames', about: 'When only a few pieces are left.',
      lessons: [
        { id: 'race', name: 'The pawn race', steps: [
          { fen: '8/8/8/8/P4k2/8/8/7K w - - 0 1', say: 'Can the pawn outrun his king? Draw a square from the pawn to the far side. If his king cannot step into it, he will never catch the pawn.', mark: ['a4', 'e4', 'e8', 'a8'] },
          { fen: '8/8/8/8/P4k2/8/8/7K w - - 0 1', say: 'He is one step outside. If you wait, he gets in. So?', find: ['a4a5'], hint: 'Every move counts in a race.', good: 'Run! He is one step too late, all the way to the end.' },
          { fen: '8/8/8/8/P4k2/8/8/7K w - - 0 1', say: 'Show me. Make a queen before he reaches you.', play: 'promote', limit: 6, good: 'You did not need to calculate six moves. You only needed to draw a square.' },
        ] },
        { id: 'kingfirst', name: 'The king goes first', steps: [
          { fen: '3k4/8/8/3K4/3P4/8/8/8 w - - 0 1', say: 'In the endgame the king is a strong piece. Do not push the pawn yet. Lead with the king, and clear the road.', find: ['d5d6', 'd5c6', 'd5e6'], wrong: {}, hint: 'Take your king to the sixth row, ahead of the pawn.', miss: 'The pawn wants a bodyguard in front. Step forward with the king.', good: 'King in front, pawn behind. With your king on the sixth row, this is always a win.' },
          { fen: '3k4/8/3K4/8/3P4/8/8/8 w - - 0 1', say: 'Bring it home against my best defense. Make a queen.', play: 'promote', limit: 15, good: 'That is the endgame every other endgame turns into. You own it now.' },
        ] },
      ],
    },
  ];
  const ALL = CHAPTERS.flatMap((c) => c.lessons.map((l) => Object.assign(l, { chapter: c.id })));
  const API = { CHAPTERS, ALL, byId: (id) => ALL.find((l) => l.id === id) || null };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Lessons = API;
})(typeof window !== 'undefined' ? window : globalThis);
