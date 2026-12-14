package com.example.a14th_test

import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Menu
import android.view.MenuInflater
import android.view.MenuItem
import android.view.View
import android.widget.Button
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import kotlin.math.roundToInt

class MainActivity : AppCompatActivity(), View.OnClickListener {

    lateinit var ivObjA: ImageView
    lateinit var ivObjB: ImageView
    lateinit var ivObjOp: ImageView
    lateinit var ivObjResult: ImageView
    lateinit var ivObjResult0: ImageView

    var number = intArrayOf(
        R.drawable.num0, R.drawable.num1, R.drawable.num2, R.drawable.num3,
        R.drawable.num4, R.drawable.num5, R.drawable.num6, R.drawable.num7,
        R.drawable.num8, R.drawable.num9
    )
    var btnNumber = intArrayOf(
        R.drawable.btn0, R.drawable.btn1, R.drawable.btn2, R.drawable.btn3,
        R.drawable.btn4, R.drawable.btn5, R.drawable.btn6, R.drawable.btn7,
        R.drawable.btn8, R.drawable.btn9
    )

    var buttonChoice = intArrayOf(R.id.buttonChoice1, R.id.buttonChoice2, R.id.buttonChoice3)
    var btnObjChoice: Array<ImageButton?> = arrayOfNulls<ImageButton>(3)

    var operator = "+"
    var question = 0
    var select: Int = 0
    var choiceValue = IntArray(3)   // 각 보기 버튼(1~3)에 들어있는 숫자
    val handler = Handler(Looper.getMainLooper())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.main)) { v, insets ->
            val systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(systemBars.left, systemBars.top, systemBars.right, systemBars.bottom)
            insets
        }

        // 리셋 버튼: 처음 상태(더하기 문제)로 되돌림
        findViewById<Button>(R.id.buttonReset).setOnClickListener {
            Calulate("+")
            Toast.makeText(applicationContext, "리셋되었습니다", Toast.LENGTH_SHORT).show()
        }

        Calulate("+")      // 처음 시작 시 (기본 '+')
    }

    fun Calulate(operator: String) {
        this.operator = operator
        var partA = (Math.random() * 9).roundToInt()
        var partB = (Math.random() * 9).roundToInt()

        ivObjOp = findViewById(R.id.imageViewOp)
        var result = 0

        // 연산 처리
        when (operator) {
            "+" -> {
                result = partA + partB
                ivObjOp.setImageResource(R.drawable.op1)
            }
            "-" -> {
                result = partA - partB
                ivObjOp.setImageResource(R.drawable.op2)
            }
            "*" -> {
                result = partA * partB
                ivObjOp.setImageResource(R.drawable.op3)
            }
            "%" -> {
                if (partA == 0) partA = 1
                if (partB == 0) partB = 1
                if (partA < partB) {
                    val swap = partB
                    partB = partA
                    partA = swap
                }
                result = partA % partB
                ivObjOp.setImageResource(R.drawable.op4)
            }
        }

        question = partB

        // 오답 만들기
        var wrongAnswer1 = partB - 1
        if (wrongAnswer1 < 0) wrongAnswer1 = 9
        var wrongAnswer2 = partB + 1
        if (wrongAnswer2 > 9) wrongAnswer2 = 0

        ivObjA = findViewById(R.id.imageViewA)
        ivObjB = findViewById(R.id.imageViewB)
        ivObjResult0 = findViewById(R.id.imageViewResult0)
        ivObjResult = findViewById(R.id.imageViewResult)

        // 문제 표시 (빈칸은 '?' 로)
        handler.removeCallbacksAndMessages(null)
        ivObjA.setImageResource(number[partA])
        ivObjB.setImageResource(R.drawable.op6)
        ivObjResult0.visibility = View.VISIBLE

        // 결과 (음수/한 자리/두 자리)
        if (result < 0) ivObjResult0.setImageResource(R.drawable.op2)
        else if (result < 10) ivObjResult0.visibility = View.GONE
        else ivObjResult0.setImageResource(number[result / 10])

        if (result < 0) ivObjResult.setImageResource(number[(result * -1) % 10])
        else ivObjResult.setImageResource(number[result % 10])

        // 정답 위치 랜덤
        val index = (Math.random() * 3).toInt()
        var index2 = index + 1
        if (index2 == 3) index2 = 0
        var index3 = index2 + 1
        if (index3 == 3) index3 = 0
        select = index

        // 버튼 객체 연결
        btnObjChoice[index] = findViewById(buttonChoice[index])
        btnObjChoice[index2] = findViewById(buttonChoice[index2])
        btnObjChoice[index3] = findViewById(buttonChoice[index3])

        // 리스너 연결
        btnObjChoice[index]?.setOnClickListener(this)
        btnObjChoice[index2]?.setOnClickListener(this)
        btnObjChoice[index3]?.setOnClickListener(this)

        // 보기 이미지
        btnObjChoice[index]?.setBackgroundResource(btnNumber[partB])
        btnObjChoice[index2]?.setBackgroundResource(btnNumber[wrongAnswer1])
        btnObjChoice[index3]?.setBackgroundResource(btnNumber[wrongAnswer2])

        // 버튼별 숫자 기억 (누른 숫자를 빈칸에 넣기 위해)
        choiceValue[index] = partB
        choiceValue[index2] = wrongAnswer1
        choiceValue[index3] = wrongAnswer2
    }

    // 보기 버튼 클릭 처리: 누른 숫자를 빈칸에 넣고 채점
    override fun onClick(view: View) {
        val pos = buttonChoice.indexOf(view.id)
        if (pos < 0) return

        handler.removeCallbacksAndMessages(null)
        ivObjB.setImageResource(number[choiceValue[pos]])   // 빈칸(?)에 누른 숫자 표시

        if (pos == select) {
            Toast.makeText(applicationContext, "정답입니다", Toast.LENGTH_SHORT).show()
            handler.postDelayed({ Calulate(operator) }, 1000)   // 1초 뒤 같은 연산으로 다음 문제
        } else {
            Toast.makeText(applicationContext, "틀렸습니다", Toast.LENGTH_SHORT).show()
            handler.postDelayed({ ivObjB.setImageResource(R.drawable.op6) }, 1000)   // 1초 뒤 다시 '?'
        }
    }

    // 옵션 메뉴
    override fun onCreateOptionsMenu(menu: Menu?): Boolean {
        val inflater: MenuInflater = menuInflater
        inflater.inflate(R.menu.option_menu, menu)
        return super.onCreateOptionsMenu(menu)
    }

    // 메뉴 항목 선택 처리
    override fun onOptionsItemSelected(item: MenuItem): Boolean {
        when (item.itemId) {
            R.id.item01 -> { Calulate("+"); return true }
            R.id.item02 -> { Calulate("-"); return true }
            R.id.item03 -> { Calulate("*"); return true }
            R.id.item04 -> { Calulate("%"); return true }
        }
        return super.onOptionsItemSelected(item)
    }
}
